import { readFileSync } from "node:fs";
import { runSearch } from "../lib/pipeline";
import type { Fact } from "../lib/schema";

process.loadEnvFile(".env.local");

type Scenario = { id: string; title: string; location: string; input: string };

function loadScenarios(): Scenario[] {
  const md = readFileSync("docs/scenarios.md", "utf8");
  const out: Scenario[] = [];
  for (const block of md.split(/^### /m).slice(1)) {
    const m = block.match(/^([A-D])\. (.+)$/m);
    const loc = block.match(/\*\*Location:\*\* (.+)/);
    const inp = block.match(/\*\*Input:\*\* "(.+)"/);
    if (m && loc && inp) out.push({ id: m[1], title: m[2], location: loc[1].trim(), input: inp[1] });
  }
  return out;
}

// Usage: npx tsx scripts/run-scenarios.ts [A B C D] [--full] [--nearby]
const args = process.argv.slice(2);
const mode = args.includes("--full") ? "full" : "test";
const nearby = args.includes("--nearby");
const ids = args.filter((a) => /^[A-D]$/i.test(a)).map((a) => a.toUpperCase());
const scenarios = loadScenarios().filter((s) => ids.length === 0 || ids.includes(s.id));

const badge = (f: Fact) => (f.status === "verified" ? "V" : "?");
const show = (label: string, f: Fact) =>
  `    ${label.padEnd(10)} [${badge(f)}] ${f.value ?? "not listed"}${f.source_id ? ` (${f.source_id})` : ""}`;

async function main() {
  for (const s of scenarios) {
    console.log(`\n=== Scenario ${s.id}: ${s.title} (${mode} mode${nearby ? ", nearby" : ""}) ===`);
    try {
      const out = await runSearch({ location: s.location, description: s.input, mode, nearby });
      const url = new Map(out.sources.map((x) => [x.id, x.url]));
      console.log(`Towns: ${out.towns.join(", ")}${out.searchedAround ? `  (searched around ${out.searchedAround})` : ""}`);
      console.log(`Queries:\n  ${out.queries.join("\n  ")}`);
      console.log(`Summary: ${out.result.needs_summary}`);
      console.log(`\nRecommendations (${out.result.recommendations.length}), V = verified, ? = confirm first:`);
      for (const r of out.result.recommendations) {
        console.log(`\n  * ${r.name}  [${r.category}]  town: ${r.town ?? "n/a"}  score ${r.match_score}`);
        console.log(`    why: ${r.why_it_matches}`);
        console.log(show("cost", r.cost));
        console.log(show("fin. aid", r.financial_aid));
        console.log(show("ages", r.ages));
        console.log(show("dates", r.dates_deadlines));
        console.log(show("eligib.", r.eligibility));
        console.log(show("location", r.location));
        console.log(`    next: ${r.next_action}`);
        for (const id of r.source_ids) console.log(`    source ${id}: ${url.get(id)}`);
      }
      console.log(`\nGaps: ${out.result.gaps.length ? out.result.gaps.join(" | ") : "none"}`);
      console.log(`Dropped by validate: ${JSON.stringify(out.report)}`);
      const t = out.timings;
      console.log(
        `Time: ${(t.total / 1000).toFixed(1)} s total (understand ${(t.understand / 1000).toFixed(1)}, research ${(t.research / 1000).toFixed(1)}, recommend ${(t.recommend / 1000).toFixed(1)})`,
      );
      console.log(`Estimated Tavily credits: ${out.creditsEstimate}`);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      console.log(`FAILED: ${err.code ?? ""} ${err.message ?? e}`);
    }
  }
}

main();
