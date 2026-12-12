import { tavily } from "@tavily/core";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { NeedsProfile, Source } from "@/lib/schema";
import { isDirectoryUrl, isOfficialUrl, officialDomainsFor } from "@/lib/officialDomains";
import { PipelineError } from "./errors";

export type Mode = "test" | "full";

export type ResearchResult = {
  queries: string[]; // open queries actually run
  officialQueries: string[];
  perQuery: { query: string; official: boolean; count: number | null }[]; // null = failed
  sources: Source[];
  extractedCount: number;
  credits: number; // estimated Tavily credits
  timings: { search: number; extract: number };
};

const CACHE_DIR = path.join(process.cwd(), ".cache", "tavily");
const MAX_PAGE_CHARS = 6000;

// Dev cache: test mode only, holds made-up scenario input, never real family input.
// Empty or failed-looking responses are not cached, so a transient empty result is not replayed.
async function cached<T>(
  mode: Mode,
  key: unknown,
  fn: () => Promise<T>,
  worthCaching: (v: T) => boolean = () => true,
): Promise<T> {
  if (mode !== "test") return fn();
  const file = path.join(
    CACHE_DIR,
    createHash("sha1").update(JSON.stringify(key)).digest("hex") + ".json",
  );
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    // miss
  }
  const value = await fn();
  if (worthCaching(value)) {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(file, JSON.stringify(value));
  }
  return value;
}

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    return (u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "") + u.search).toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

type RawHit = { title: string; url: string; content: string; score: number };

export async function research(
  profile: NeedsProfile,
  location: string,
  mode: Mode,
  areaText: string[] = [],
  onProgress?: (text: string) => void,
): Promise<ResearchResult> {
  const full = mode === "full";
  let client: ReturnType<typeof tavily>;
  try {
    client = tavily({ apiKey: process.env.TAVILY_API_KEY });
  } catch {
    // Missing key: same friendly error as an unreachable search service.
    throw new PipelineError("SEARCH_UNAVAILABLE");
  }
  const domains = officialDomainsFor(location, profile.town, profile.county, areaText);

  const queries = full ? profile.queries.slice(0, 6) : pickTestQueries(profile.queries, profile.specific_activities);
  const searchDepth = full ? "advanced" : "basic";
  const maxResults = full ? 10 : 5;
  const perSearchCredits = full ? 2 : 1;

  const jobs = queries.map((q) => ({ query: q, official: false }));
  const officialQueries = officialQueriesFor(profile, queries, full);
  for (const q of officialQueries) jobs.push({ query: q, official: true });

  let credits = 0;
  const t0 = Date.now();
  const settled = await Promise.all(
    jobs.map(async (job) => {
      const opts = {
        searchDepth,
        maxResults,
        topic: "general",
        country: "united states",
        timeRange: "year",
        timeout: 20,
        ...(job.official ? { includeDomains: domains } : {}),
      };
      onProgress?.(`Searching: ${shortQuery(job.query)}`);
      try {
        const res = await cached(
          mode,
          { s: job.query, opts },
          () => client.search(job.query, opts as never),
          (v) => v.results.length > 0,
        );
        credits += perSearchCredits;
        const hits: RawHit[] = res.results.map((r) => ({
          title: r.title,
          url: r.url,
          content: r.content,
          score: r.score,
        }));
        return { job, hits };
      } catch {
        return { job, hits: null };
      }
    }),
  );
  const searchMs = Date.now() - t0;

  const perQuery = settled.map((s) => ({
    query: s.job.query,
    official: s.job.official,
    count: s.hits ? s.hits.length : null,
  }));
  const succeeded = settled.filter((s) => s.hits !== null);
  if (succeeded.length === 0) throw new PipelineError("SEARCH_UNAVAILABLE");

  // Merge, dedupe by URL (keep best score), keep top 20.
  const byUrl = new Map<string, RawHit>();
  for (const s of succeeded) {
    for (const h of s.hits!) {
      const k = normalizeUrl(h.url);
      const prev = byUrl.get(k);
      if (!prev || h.score > prev.score) byUrl.set(k, h);
    }
  }
  const top = [...byUrl.values()].sort((a, b) => b.score - a.score).slice(0, 20);
  if (top.length === 0) throw new PipelineError("NO_RESULTS");

  const sources: Source[] = top.map((h, i) => ({
    id: `s${i + 1}`,
    url: h.url,
    title: h.title,
    content: h.content,
    score: h.score,
    official: isOfficialUrl(h.url, domains),
    extracted: false,
  }));

  // Extract the 5 best pages, preferring official and program pages over directories.
  let extractedCount = 0;
  let extractMs = 0;
  if (full) {
    const pick = [...sources]
      .sort((a, b) => rank(b) - rank(a) || b.score - a.score)
      .slice(0, 5);
    const t1 = Date.now();
    for (const p of pick) onProgress?.(`Reading ${hostOf(p.url)}`);
    try {
      const res = await client.extract(
        pick.map((s) => s.url),
        {
          extractDepth: "basic",
          format: "markdown",
          query: profile.needs_summary,
          chunksPerSource: 3,
          timeout: 15,
        } as never,
      );
      for (const r of res.results) {
        const src = sources.find((s) => normalizeUrl(s.url) === normalizeUrl(r.url));
        if (src && r.rawContent) {
          src.content = r.rawContent.slice(0, MAX_PAGE_CHARS);
          src.extracted = true;
          extractedCount++;
        }
      }
      credits += Math.ceil(extractedCount / 5);
    } catch {
      // Carry on with snippets.
    }
    extractMs = Date.now() - t1;
  }

  return {
    queries,
    officialQueries,
    perQuery,
    sources,
    extractedCount,
    credits,
    timings: { search: searchMs, extract: extractMs },
  };
}

function rank(s: Source): number {
  if (isDirectoryUrl(s.url)) return 0;
  return s.official ? 2 : 1;
}

const firstWord = (a: string) => a.trim().toLowerCase().split(/\s+/)[0] ?? "";

// Test mode runs 3 queries: one per named activity (up to 2), then the scholarship / financial
// aid query, then whatever comes first.
function pickTestQueries(all: string[], activities: string[]): string[] {
  const chosen: string[] = [];
  const add = (q?: string) => {
    if (q && !chosen.includes(q) && chosen.length < 3) chosen.push(q);
  };
  for (const a of activities.slice(0, 2)) {
    const w = firstWord(a);
    if (w) add(all.find((q) => q.toLowerCase().includes(w)));
  }
  add(all.find((q) => /scholarship|financial aid|financial assistance|fee assistance|reduced fee/i.test(q)));
  all.forEach(add);
  return chosen;
}

// Official-sites queries (includeDomains = the area's official sites). One per named activity
// plus the town, so "soccer" reaches the town parks and recreation pages. With no named
// activity, full mode repeats the strongest query; test mode skips it.
function officialQueriesFor(profile: NeedsProfile, queries: string[], full: boolean): string[] {
  const town = profile.town?.trim();
  const acts = profile.specific_activities.map((a) => a.trim()).filter(Boolean);
  if (town && acts.length > 0) {
    return acts.slice(0, full ? 2 : 1).map((a) => `${a} ${town} NC parks and recreation registration`);
  }
  return full ? [queries[0]] : [];
}

// Progress lines show a short query and a hostname only, never a full URL.
function shortQuery(q: string): string {
  const t = q.replace(/\s+/g, " ").trim();
  return t.length > 56 ? t.slice(0, 55).trimEnd() + "…" : t;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "page";
  }
}
