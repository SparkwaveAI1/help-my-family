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
  officialQuery: string | null;
  perQuery: { query: string; official: boolean; count: number | null }[]; // null = failed
  sources: Source[];
  extractedCount: number;
  credits: number; // estimated Tavily credits
  timings: { search: number; extract: number };
};

const CACHE_DIR = path.join(process.cwd(), ".cache", "tavily");
const MAX_PAGE_CHARS = 6000;

// Dev cache: test mode only, holds made-up scenario input, never real family input.
async function cached<T>(mode: Mode, key: unknown, fn: () => Promise<T>): Promise<T> {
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
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, JSON.stringify(value));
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
): Promise<ResearchResult> {
  const full = mode === "full";
  const client = tavily({ apiKey: process.env.TAVILY_API_KEY });
  const domains = officialDomainsFor(location, profile.town, profile.county, areaText);

  const queries = full ? profile.queries.slice(0, 6) : pickTestQueries(profile.queries);
  const searchDepth = full ? "advanced" : "basic";
  const maxResults = full ? 10 : 5;
  const perSearchCredits = full ? 2 : 1;

  const jobs = queries.map((q) => ({ query: q, official: false }));
  const officialQuery = full ? queries[0] : null;
  if (officialQuery) jobs.push({ query: officialQuery, official: true });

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
      try {
        const res = await cached(mode, { s: job.query, opts }, () =>
          client.search(job.query, opts as never),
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
    officialQuery,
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

// Test mode runs 3 queries, but keeps one scholarship / financial-aid query if there is one.
function pickTestQueries(all: string[]): string[] {
  const aid = all.find((q) => /scholarship|financial aid|fee assistance/i.test(q));
  const first = all.slice(0, 3);
  if (!aid || first.includes(aid)) return first;
  return [...first.slice(0, 2), aid];
}
