import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { SearchResult, type NeedsProfile, type Source } from "@/lib/schema";
import { PipelineError } from "./errors";

export const SYSTEM = `You turn numbered web sources into recommendations for a busy parent looking for local family resources in North Carolina.

Rules:
- Use only the numbered sources. If a field isn't in them, set value to null. Never invent a fact, name, price, date or phone number.
- Every recommendation cites source_ids that exist in the list. Every fact that has a value names the source_id it came from.
- "verified" means the source states it plainly and it looks current. Anything older than this season, inferred, or from a directory site rather than the program's own page is "needs_confirmation".
- Rank by fit with the family's stated needs, budget, ages and schedule. Prefer free or low-cost options when money is tight. When two options fit equally, rank the cheaper one higher (higher match_score).
- financial_aid: many paid programs offer scholarships, sliding-scale fees, fee assistance or financial aid. Set financial_aid.value to a short note (for example "Need-based discounts of 25% to 95%") only when a source says the program or its organization offers such help, and give its source_id. Otherwise set value to null, which the page shows as "Not listed". Never guess it. It follows the same verified / needs_confirmation rule as other facts.
- A paid program that offers financial aid is a fit for a budget-limited family, not a miss. Say so in why_it_matches (for example "Costs money, but financial help is offered").
- Always fill the cost fact. If a program offers reduced fees, fee assistance or scholarships, say so in why_it_matches and mark that detail needs_confirmation unless the source states it plainly.
- Rank a program's own page and official town, county, library, school and state pages above directory and listing sites (Care.com, pantry directories, camp aggregators, news roundups). Facts that come only from a directory site are needs_confirmation.
- Location: set "town" to the town where the program takes place (for example "Cary"). Set it to null only for county-wide, statewide or online programs. Drop any program located outside the allowed towns, and anything outside North Carolina (for example Durham, Ontario, or a Cary outside NC). County-wide, statewide and online help is fine.
- Write for a busy parent: plain words, short sentences, one clear next step each (next_action).
- No diagnosis, eligibility promises or legal advice; quote the program's own criteria.
- Keep the output short, because length is what makes this step slow: description is one sentence, why_it_matches is at most two short sentences, next_action is one short sentence, fact values are short phrases. Skip contact fields the sources do not give (value null).
- Named activities: if the family named a specific activity (see "Named activities" below) and no source gives you a program for it, put that activity in gaps by name (for example "No youth soccer program found in the sources"). Never pad the list with a different sport to fill the gap.
- Merge duplicates. Return at most 6 recommendations, best first. If a need has no good source, list it in gaps instead of guessing.
- needs_summary: no names, no health details repeated back.
- disclaimer: "Details change; confirm with each program."`;

// Extracted pages keep more text than search snippets; both are trimmed to keep input small.
const PAGE_CHARS = 3500;
const SNIPPET_CHARS = 900;

function sourcesBlock(sources: Source[]): string {
  return sources
    .map((s) => {
      const body = s.content.slice(0, s.extracted ? PAGE_CHARS : SNIPPET_CHARS);
      return `[${s.id}] ${s.title}\nURL: ${s.url}${s.official ? "\n(official site)" : ""}\n${body}`;
    })
    .join("\n\n---\n\n");
}

async function attempt(
  client: Anthropic,
  profile: NeedsProfile,
  allowedTowns: string[],
  sources: Source[],
  timeoutMs: number,
  similarTo?: string,
): Promise<SearchResult> {
  const user = buildUserPrompt(profile, allowedTowns, sources, similarTo);
  return runOnce(client, user, timeoutMs);
}

export function buildUserPrompt(
  profile: NeedsProfile,
  allowedTowns: string[],
  sources: Source[],
  similarTo?: string,
): string {
  const today = new Date().toISOString().slice(0, 10);
  return `Today: ${today}
Allowed towns: ${allowedTowns.length ? allowedTowns.join(", ") : "not restricted"}
${
    similarTo
      ? `Similar-programs request: the family liked "${similarTo}". Return programs similar to it, not that program itself, with the cheapest options ranked first (free before low cost before paid; a paid program with financial aid ranks above one without).\n`
      : ""
  }
Family needs (no names):
${JSON.stringify(
  {
    summary: profile.needs_summary,
    categories: profile.categories,
    children_ages: profile.children_ages,
    named_activities: profile.specific_activities,
    budget: profile.budget,
    schedule: profile.schedule,
    transport: profile.transport,
    language: profile.language,
    urgency: profile.urgency,
  },
  null,
  1,
)}

Sources:
${sourcesBlock(sources)}`;
}

async function runOnce(client: Anthropic, user: string, timeoutMs: number): Promise<SearchResult> {
  let msg;
  try {
    msg = await client.messages.parse(
      {
        model: "claude-sonnet-5-5",
        max_tokens: 10000,
        system: SYSTEM,
        messages: [{ role: "user", content: user }],
        output_config: { effort: "medium", format: zodOutputFormat(SearchResult) },
      },
      { timeout: timeoutMs, maxRetries: 0 },
    );
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new PipelineError("TIMEOUT");
    throw new PipelineError("AI_UNAVAILABLE");
  }
  if (msg.stop_reason === "refusal") throw new PipelineError("AI_REFUSED");
  if (msg.stop_reason === "max_tokens") throw new PipelineError("AI_TRUNCATED");
  if (!msg.parsed_output) throw new PipelineError("AI_UNAVAILABLE");
  return msg.parsed_output;
}

// First try with up to 15 sources; if it fails, one retry with fewer sources in the time
// that is left. `budgetMs` is how long this step may take in total (the route's 60 s limit
// minus what earlier steps used).
export async function recommend(
  client: Anthropic,
  profile: NeedsProfile,
  allowedTowns: string[],
  sources: Source[],
  budgetMs = 40_000,
  similarTo?: string,
): Promise<SearchResult> {
  const start = Date.now();
  const first = Math.max(5_000, Math.min(40_000, budgetMs));
  try {
    return await attempt(client, profile, allowedTowns, sources.slice(0, 15), first, similarTo);
  } catch (e) {
    if (e instanceof PipelineError && e.code === "AI_REFUSED") throw e;
    const left = budgetMs - (Date.now() - start);
    if (left < 10_000) throw e;
    return await attempt(client, profile, allowedTowns, sources.slice(0, 8), left, similarTo);
  }
}
