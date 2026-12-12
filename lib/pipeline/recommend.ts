import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { SearchResult, type NeedsProfile, type Source } from "@/lib/schema";
import { PipelineError } from "./errors";

const SYSTEM = `You turn numbered web sources into recommendations for a busy parent looking for local family resources in North Carolina.

Rules:
- Use only the numbered sources. If a field isn't in them, set value to null. Never invent a fact, name, price, date or phone number.
- Every recommendation cites source_ids that exist in the list. Every fact that has a value names the source_id it came from.
- "verified" means the source states it plainly and it looks current. Anything older than this season, inferred, or from a directory site rather than the program's own page is "needs_confirmation".
- Rank by fit with the family's stated needs, budget, ages and schedule. Prefer free or low-cost options when money is tight. When two options fit equally, rank the cheaper one higher (higher match_score).
- Always fill the cost fact. If a program offers reduced fees, fee assistance or scholarships, say so in why_it_matches and mark that detail needs_confirmation unless the source states it plainly.
- Rank a program's own page and official town, county, library, school and state pages above directory and listing sites (Care.com, pantry directories, camp aggregators, news roundups). Facts that come only from a directory site are needs_confirmation.
- Location: set "town" to the town where the program takes place (for example "Cary"). Set it to null only for county-wide, statewide or online programs. Drop any program located outside the allowed towns, and anything outside North Carolina (for example Durham, Ontario, or a Cary outside NC). County-wide, statewide and online help is fine.
- Write for a busy parent: plain words, short sentences, one clear next step each (next_action).
- No diagnosis, eligibility promises or legal advice; quote the program's own criteria.
- Merge duplicates. Return at most 8 recommendations, best first. If a need has no good source, list it in gaps instead of guessing.
- needs_summary: no names, no health details repeated back.
- disclaimer: "Details change; confirm with each program."`;

function sourcesBlock(sources: Source[]): string {
  return sources
    .map((s) => `[${s.id}] ${s.title}\nURL: ${s.url}${s.official ? "\n(official site)" : ""}\n${s.content}`)
    .join("\n\n---\n\n");
}

async function attempt(
  client: Anthropic,
  profile: NeedsProfile,
  allowedTowns: string[],
  sources: Source[],
  timeoutMs: number,
): Promise<SearchResult> {
  const today = new Date().toISOString().slice(0, 10);
  const user = `Today: ${today}
Allowed towns: ${allowedTowns.length ? allowedTowns.join(", ") : "not restricted"}

Family needs (no names):
${JSON.stringify(
  {
    summary: profile.needs_summary,
    categories: profile.categories,
    children_ages: profile.children_ages,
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

// One retry with fewer sources, then a clear error.
export async function recommend(
  client: Anthropic,
  profile: NeedsProfile,
  allowedTowns: string[],
  sources: Source[],
): Promise<SearchResult> {
  try {
    return await attempt(client, profile, allowedTowns, sources, 35_000);
  } catch (e) {
    if (e instanceof PipelineError && e.code === "AI_REFUSED") throw e;
    return await attempt(client, profile, allowedTowns, sources.slice(0, 10), 20_000);
  }
}
