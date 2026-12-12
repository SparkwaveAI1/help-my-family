import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NeedsProfile } from "@/lib/schema";
import { PipelineError } from "./errors";

const SYSTEM = `You help a parent find local family resources in North Carolina (the Triangle area: Durham, Wake, Orange counties).
From the parent's location and description, produce a needs profile and search queries.

Rules:
- Never repeat names or health details in needs_summary; describe needs in general terms (for example "a toddler with a possible speech delay" becomes "early childhood developmental support").
- Return 4 to 6 queries. Each query is narrow and names the town or county plus "NC", ONE specific need, the child's age when known, and a word like "registration", "free", "subsidy", "schedule", "after school", "storytime", "pantry" or "2026".
  Good: "free toddler storytime Cary NC library", "Cary NC youth soccer registration spring 2027 ages 7".
- Cover each distinct need with at least one query; put the most important need first.
- Specific activities: when the description names a specific activity (soccer, swim, robotics, piano, art...), list each one in specific_activities as a short lowercase name of one or two words (for example "soccer", "swim", "robotics"; at most 4). For EACH one, write at least one query that names that activity plus the family's town and NC, even when the activity is only one of several needs. Use an empty list when only general needs are named.
- Cost focus: when the family mentions activities, sports, art, music, STEM or learning, treat cost as a priority even if they don't say so. Set budget to "low cost preferred" if they gave no budget. For each of those needs, write at least one query that includes "free" or "low cost". Also write one query for the main paid activity or care need that includes "scholarship", "financial assistance" or "reduced fees" plus the family's town and that activity (for example "Cary NC youth soccer financial assistance scholarship", "Cary YMCA swim lessons financial assistance", "Durham NC after school care fee assistance"). Do this whenever any need is a paid program (activities, classes, sports, camps, child care), even if the family doesn't mention money. Put that query in the first three queries.
- Use the category "arts_music" for art, music, dance and theater; "sports_recreation" for sports and swim; "education" for tutoring, STEM and learning programs; "free_affordable" when cost is the main need.
- Search area: when a search area is given, set town and county from it, and name only towns from that list in queries. The family's own town comes first. When several towns are listed ("nearby" is on), name the family's town in most queries and spread the neighbors across the rest, or name two towns in one query. Never name a town outside the list. When no search area is given, work out the town and county from the location yourself.
- Always include "NC" or "North Carolina" so results from other states (for example Durham, Ontario) are avoided.
- If the location is clearly not a real place or the description has no family need, return an empty queries array.
- Use null for anything the parent did not say. Do not guess.`;

export type UnderstandResult = { profile: NeedsProfile };

export type SearchArea = { towns: string[]; county: string | null; nearby: boolean };

export async function understand(
  client: Anthropic,
  location: string,
  description: string,
  area?: SearchArea,
): Promise<UnderstandResult> {
  let msg;
  try {
    msg = await client.messages.parse(
      {
        model: "claude-sonnet-5-5",
        max_tokens: 2000,
        system: SYSTEM,
        messages: [
          {
            role: "user",
            content: `Location: ${location}\n${areaLine(area)}\nAbout the family: ${description}`,
          },
        ],
        output_config: { effort: "low", format: zodOutputFormat(NeedsProfile) },
      },
      { timeout: 20_000, maxRetries: 0 },
    );
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new PipelineError("TIMEOUT");
    throw new PipelineError("AI_UNAVAILABLE");
  }

  if (msg.stop_reason === "refusal") throw new PipelineError("AI_REFUSED");
  if (msg.stop_reason === "max_tokens") throw new PipelineError("AI_TRUNCATED");

  const profile = msg.parsed_output;
  if (!profile) throw new PipelineError("AI_UNAVAILABLE");

  const queries = profile.queries.map((q) => q.trim()).filter(Boolean).slice(0, 6);
  if (queries.length === 0) throw new PipelineError("NEED_MORE_INFO");

  return { profile: { ...profile, queries } };
}

function areaLine(area?: SearchArea): string {
  if (!area) return "Search area: not given; work it out from the location.\n";
  return `Search area: ${area.towns.join(", ")}${area.county ? ` (${area.county} County)` : ""}. ${
    area.nearby ? "Nearby towns are included." : "Home town only."
  }\n`;
}
