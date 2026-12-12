import assert from "node:assert/strict";
import { TOWN_ENTRIES, ZIP_TABLE, resolveLocation, searchTowns } from "../lib/areas";
import { runSearch } from "../lib/pipeline";
import { validate } from "../lib/pipeline/validate";
import type { Recommendation, SearchResult, Source } from "../lib/schema";

process.loadEnvFile(".env.local");

let failures = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log("PASS", name);
  } catch (e) {
    failures++;
    console.log("FAIL", name, "\n    ", (e as Error).message);
  }
}

const fact = { value: null, status: "needs_confirmation" as const, source_id: null };
const rec = (name: string, town: string | null, ids = ["s1"]): Recommendation => ({
  name, category: "sports_recreation", description: "d", why_it_matches: "w", location: fact,
  town, cost: fact, financial_aid: fact, ages: fact, dates_deadlines: fact, eligibility: fact,
  contact: { phone: fact, email: fact, website: fact }, source_ids: ids, next_action: "n", match_score: 0.5,
});

async function main() {
  // ---- free unit checks ----
  await check("ZIP table: no ZIP listed under two towns", () => {
    const total = TOWN_ENTRIES.reduce((n, t) => n + t.zips.length, 0);
    assert.equal(Object.keys(ZIP_TABLE).length, total);
  });
  await check("every town has 2 to 4 nearby towns, all of which exist in the table", () => {
    const names = new Set(TOWN_ENTRIES.map((t) => t.town));
    for (const t of TOWN_ENTRIES) {
      assert.ok(t.nearbyTowns.length >= 2 && t.nearbyTowns.length <= 4, t.town);
      for (const n of t.nearbyTowns) assert.ok(names.has(n), `${t.town} -> ${n}`);
    }
  });
  await check("ZIP and typed town resolve to the same entry", () => {
    for (const input of ["27513", "Cary", "cary, nc", "Town of Cary", "Cary NC 27513"]) {
      const r = resolveLocation(input);
      assert.ok(r.known && r.area.town === "Cary", input);
    }
    const w = resolveLocation("Wake Forest");
    assert.ok(w.known && w.area.town === "Wake Forest");
  });
  await check("unknown ZIP or town is not matched", () => {
    assert.equal(resolveLocation("asdfgh").known, false);
    assert.equal(resolveLocation("Mebane, NC").known, false);
    assert.equal(resolveLocation("90210").known, false);
  });
  await check("27513 nearby covers Cary, Morrisville, Apex, Raleigh", () => {
    const r = resolveLocation("27513");
    assert.ok(r.known);
    if (r.known) {
      assert.deepEqual(searchTowns(r.area, true), ["Cary", "Morrisville", "Apex", "Raleigh"]);
      assert.deepEqual(searchTowns(r.area, false), ["Cary"]);
    }
  });
  await check("validate drops out-of-area towns, keeps county-wide and unknown-source drops", () => {
    const sources = [{ id: "s1" }] as Source[];
    const result = {
      needs_summary: "", gaps: [], disclaimer: "",
      recommendations: [rec("A", "Cary"), rec("B", "Durham"), rec("C", null), rec("D", "Wake County"), rec("E", "Apex", ["s9"])],
    } as SearchResult;
    const out = validate(result, sources, ["Cary", "Morrisville", "Apex", "Raleigh"]);
    assert.deepEqual(out.result.recommendations.map((r) => r.name).sort(), ["A", "C", "D"]);
    assert.equal(out.report.outOfArea, 1);
    assert.equal(out.report.unknownSource, 1);
  });

  await check("validate never keeps Verified on 'not listed / not published / not available'", () => {
    const sources = [{ id: "s1" }] as Source[];
    const v = (value: string) => ({ value, status: "verified" as const, source_id: "s1" });
    const bad = ["Not listed", "Camp schedule not yet published", "Prices are not available online", "Not listed in the source", "TBD", "No price listed", "Unknown", "Dates aren't posted yet", "Contact info is not provided"];
    const good = ["Free", "$60 resident / $85 non-resident", "Sat 10 am-2 pm", "Ages 5-14", "1408 Boulderstone Way, Cary, NC 27519", "Register by Jan 9"];
    for (const value of bad) {
      const out = validate({ needs_summary: "", gaps: [], disclaimer: "", recommendations: [{ ...rec("A", "Cary"), cost: v(value) }] } as SearchResult, sources, []);
      assert.equal(out.result.recommendations[0].cost.status, "needs_confirmation", value);
    }
    for (const value of good) {
      const out = validate({ needs_summary: "", gaps: [], disclaimer: "", recommendations: [{ ...rec("A", "Cary"), cost: v(value) }] } as SearchResult, sources, []);
      assert.equal(out.result.recommendations[0].cost.status, "verified", value);
    }
  });

  await check("financial_aid: 'Not listed' and 'none' become null; a real note stays", () => {
    const sources = [{ id: "s1" }] as Source[];
    const a = (value: string | null) => ({ value, status: "verified" as const, source_id: "s1" });
    const run = (value: string | null) =>
      validate({ needs_summary: "", gaps: [], disclaimer: "", recommendations: [{ ...rec("A", "Cary"), financial_aid: a(value) }] } as SearchResult, sources, []).result.recommendations[0].financial_aid;
    for (const v of ["Not listed", "None", "No financial aid", "n/a", null]) assert.equal(run(v).value, null, String(v));
    const kept = run("Need-based discounts of 25% to 95%");
    assert.equal(kept.value, "Need-based discounts of 25% to 95%");
    assert.equal(kept.status, "verified");
  });

  await check("one tag per field: absent values become null (no tag); mixed text keeps one tag", () => {
    const sources = [{ id: "s1" }] as Source[];
    const f = (value: string | null, status: "verified" | "needs_confirmation" = "verified") => ({ value, status, source_id: "s1" });
    const run = (value: string | null) =>
      validate({ needs_summary: "", gaps: [], disclaimer: "", recommendations: [{ ...rec("A", "Cary"), cost: f(value) }] } as SearchResult, sources, []).result.recommendations[0].cost;
    for (const v of ["Not listed", "", "See price table", "see the price table below", "Check the website", null]) {
      const c = run(v);
      assert.equal(c.value, null, String(v));
      assert.equal(c.status, "needs_confirmation", String(v));
      assert.equal(c.source_id, null, String(v));
    }
    const mixed = run("Not listed; town leagues are the cheapest option, per the town page for all leagues this year");
    assert.ok(mixed.value && mixed.value.includes("cheapest"));
    assert.equal(mixed.status, "needs_confirmation");
    assert.equal(run("$60 resident / $85 non-resident").status, "verified");
  });

  // ---- integration (test mode: basic Tavily searches, cached) ----
  const desc = "We just moved here. Our kids are 7 and 12. The 7-year-old wants soccer, the 12-year-old likes robotics. Low cost, weekends.";

  await check("27513 + nearby returns only Cary, Morrisville, Apex or Raleigh results", async () => {
    const out = await runSearch({ location: "27513", description: desc, mode: "test", nearby: true });
    const allowed = new Set(["cary", "morrisville", "apex", "raleigh"]);
    console.log(`     towns searched: ${out.towns.join(", ")}`);
    console.log(`     queries:\n       ${out.queries.join("\n       ")}`);
    console.log(`     dropped: ${JSON.stringify(out.report)}`);
    for (const r of out.result.recommendations) {
      console.log(`     - ${r.name} [${r.town ?? "no town"}] cost: ${r.cost.value ?? "not listed"}`);
    }
    assert.ok(out.result.recommendations.length >= 1, "no recommendations");
    for (const r of out.result.recommendations) {
      if (r.town) assert.ok(allowed.has(r.town.toLowerCase().replace(/,?\s*nc$/i, "").trim()), `${r.name} is in ${r.town}`);
    }
    assert.equal(out.searchedAround, null);
  });

  await check("town not in the table falls back to Claude and reports 'searched around'", async () => {
    const out = await runSearch({ location: "Mebane, NC", description: "Free kids activities on weekends, my kids are 6 and 9.", mode: "test" });
    console.log(`     searched around: ${out.searchedAround}; towns: ${out.towns.join(", ")}`);
    assert.ok(out.searchedAround && /mebane/i.test(out.searchedAround));
  });

  console.log(failures ? `\n${failures} FAILED` : "\nAll passed");
  process.exit(failures ? 1 : 0);
}

main();
