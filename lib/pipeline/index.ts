import Anthropic from "@anthropic-ai/sdk";
import { countiesFor, resolveLocation, searchTowns } from "@/lib/areas";
import type { SearchResult } from "@/lib/schema";
import { PipelineError } from "./errors";
import { recommend } from "./recommend";
import { research, type Mode } from "./research";
import { understand } from "./understand";
import { validate, type ValidationReport } from "./validate";

export type RunSearchInput = {
  location: string;
  description: string;
  mode: Mode;
  nearby?: boolean; // false = "My town", true = "My town and nearby"
  onProgress?: (text: string) => void; // real steps, for streaming to the page
  similarTo?: string; // "Find more like this": a program name; ask for similar, cheaper first
};

export type RunSearchOutput = {
  result: SearchResult;
  sources: { id: string; url: string; title: string }[];
  queries: string[];
  towns: string[]; // towns the search covered
  searchedAround: string | null; // set when the ZIP/town was not in lib/areas.ts
  creditsEstimate: number;
  report: ValidationReport;
  timings: { understand: number; research: number; recommend: number; total: number };
};

export async function runSearch(input: RunSearchInput): Promise<RunSearchOutput> {
  const t0 = Date.now();
  const client = new Anthropic();
  const nearby = input.nearby ?? false;
  input.onProgress?.("Planning searches…");

  // 1. Location from the table, no geocoding.
  const resolved = resolveLocation(input.location);
  const known = resolved.known ? resolved.area : null;
  const knownTowns = known ? searchTowns(known, nearby) : [];

  // 2. Understand (Claude fills in the town when the table doesn't know it).
  const { profile } = await understand(
    client,
    input.location,
    input.similarTo ? withSimilar(input.description, input.similarTo) : input.description,
    known ? { towns: knownTowns, county: known.county, nearby } : undefined,
  );
  const tUnderstand = Date.now() - t0;

  // Fallback: Claude's reading of the location. Only the home town is allowed then.
  const towns = known ? knownTowns : profile.town ? [profile.town] : [];
  const searchedAround = known ? null : profile.town;
  const counties = known ? countiesFor(towns) : profile.county ? [profile.county] : [];

  // 3. Research (official domains for those towns and counties).
  const t1 = Date.now();
  const r = await research(profile, input.location, input.mode, [...towns, ...counties], input.onProgress);
  const tResearch = Date.now() - t1;

  // 4. Evaluate, 5. validate.
  const t2 = Date.now();
  input.onProgress?.("Checking sources…");
  // Whole request must finish inside the route's 60 s limit; leave a few seconds for the response.
  const budget = Math.max(10_000, 56_000 - (Date.now() - t0));
  const raw = await recommend(client, profile, towns, r.sources, budget, input.similarTo);
  const validated = validate(raw, r.sources, towns);
  const report = validated.report;
  const result = input.similarTo ? dropProgram(validated.result, input.similarTo) : validated.result;
  const tRecommend = Date.now() - t2;

  if (result.recommendations.length === 0 && result.gaps.length === 0) {
    throw new PipelineError("NO_RESULTS");
  }

  return {
    result,
    sources: r.sources.map(({ id, url, title }) => ({ id, url, title })),
    queries: r.queries,
    towns,
    searchedAround,
    creditsEstimate: r.credits,
    report,
    timings: {
      understand: tUnderstand,
      research: tResearch,
      recommend: tRecommend,
      total: Date.now() - t0,
    },
  };
}

function withSimilar(description: string, similarTo: string): string {
  return `${description}\n\nThe family liked a program called "${similarTo}". Find similar programs nearby, cheaper options first. Do not return that program itself.`;
}

// The original program is never "similar to" itself.
function dropProgram(result: SearchResult, name: string): SearchResult {
  const key = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
  return { ...result, recommendations: result.recommendations.filter((r) => key(r.name) !== key(name)) };
}
