// Dev only: time the evaluate call against a saved full-mode research result.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SYSTEM, buildUserPrompt } from "../lib/pipeline/recommend";
import { research } from "../lib/pipeline/research";
import { understand } from "../lib/pipeline/understand";
import { SearchResult } from "../lib/schema";

process.loadEnvFile(".env.local");
const FILE = ".cache/b-full.json";

async function main() {
  const client = new Anthropic();
  if (!existsSync(FILE)) {
    const { profile } = await understand(client, "Cary, NC", "We just moved to Cary. Our kids are 7 and 12. The 7-year-old wants to play soccer and learn to swim, the 12-year-old loves coding and robotics. We can spend a moderate amount and prefer weekends.", { towns: ["Cary"], county: "Wake", nearby: false });
    const r = await research(profile, "Cary, NC", "full", ["Cary", "Wake"]);
    mkdirSync(".cache", { recursive: true });
    writeFileSync(FILE, JSON.stringify({ profile, r }));
    console.log(`saved research: ${r.sources.length} sources, ${r.extractedCount} extracted, ${r.credits} credits, search ${r.timings.search} ms, extract ${r.timings.extract} ms`);
  }
  const { profile, r } = JSON.parse(readFileSync(FILE, "utf8"));
  const variants: [string, number, "low" | "medium"][] = [
    ["15 sources, medium", 15, "medium"],
    ["10 sources, medium", 10, "medium"],
  ];
  const only = process.argv[2];
  for (const [name, n, effort] of variants) {
    if (only && !name.startsWith(only)) continue;
    const user = buildUserPrompt(profile, ["Cary"], r.sources.slice(0, n));
    const t = Date.now();
    try {
      const msg = await client.messages.parse(
        { model: "claude-sonnet-5-5", max_tokens: 12000, system: SYSTEM, messages: [{ role: "user", content: user }], output_config: { effort, format: zodOutputFormat(SearchResult) } },
        { timeout: 170_000, maxRetries: 0 },
      );
      console.log(`${name}: ${((Date.now() - t) / 1000).toFixed(1)} s, in ${msg.usage.input_tokens} tok, out ${msg.usage.output_tokens} tok, ${msg.parsed_output?.recommendations.length} recs, stop ${msg.stop_reason}`);
    } catch (e) {
      console.log(`${name}: ERROR ${(e as Error).message} after ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
  }
}
main();
