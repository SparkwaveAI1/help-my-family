import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";
import { understand } from "../lib/pipeline/understand";
import { research } from "../lib/pipeline/research";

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

const args = process.argv.slice(2);
const full = args.includes("--full");
const mode = full ? "full" : "test";
const ids = args.filter((a) => /^[A-D]$/i.test(a)).map((a) => a.toUpperCase());

const scenarios = loadScenarios().filter((s) => ids.length === 0 || ids.includes(s.id));
async function main() {
const client = new Anthropic();

for (const s of scenarios) {
  console.log(`\n=== Scenario ${s.id}: ${s.title} (${mode} mode) ===`);
  const t0 = Date.now();
  try {
    const { profile } = await understand(client, s.location, s.input);
    const tUnderstand = Date.now() - t0;
    console.log(`Profile: town=${profile.town} county=${profile.county} ages=${profile.children_ages.join(", ")}`);
    console.log(`Understand: ${tUnderstand} ms`);

    const r = await research(profile, s.location, mode);
    console.log("\nQueries:");
    for (const q of r.perQuery) {
      console.log(`  ${q.official ? "[official] " : ""}${q.query} -> ${q.count ?? "FAILED"} results`);
    }
    console.log(`\nDistinct sources: ${r.sources.length}  (extracted pages: ${r.extractedCount})`);
    console.log("Top 10 sources:");
    for (const src of r.sources.slice(0, 10)) {
      console.log(`  ${src.id}${src.official ? " *" : ""} ${src.title}\n      ${src.url}`);
    }
    console.log(
      `\nTiming: understand ${tUnderstand} ms, search ${r.timings.search} ms, extract ${r.timings.extract} ms`,
    );
    console.log(`Estimated Tavily credits: ${r.credits}`);
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.log(`FAILED: ${err.code ?? ""} ${err.message ?? e}`);
  }
}
}

main();
