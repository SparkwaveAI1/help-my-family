"use client";

import { useEffect, useRef, useState } from "react";
import ResultCard, { type SourceRef } from "./ResultCard";
import { HELP_TILES, CATEGORY_META } from "@/lib/categories";
import type { SearchResult } from "@/lib/schema";

type ApiOk = {
  result: SearchResult;
  sources: SourceRef[];
  queries: string[];
  towns: string[];
  searchedAround: string | null;
};

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string; retryable: boolean }
  | { kind: "done"; data: ApiOk };

const MAX_DESCRIPTION = 1500;
const CLIENT_TIMEOUT_MS = 60_000;
const MAX_STEP_LINES = 6;

const STEPS = [
  "Tell us about your family.",
  "We search local programs and official sites.",
  "You get a short list with costs, ages, dates and a next step, each linked to its source.",
];

export default function HomeClient() {
  // Everything lives in memory only: nothing the parent types is stored.
  const [location, setLocation] = useState("");
  const [nearby, setNearby] = useState(false);
  const [description, setDescription] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const [steps, setSteps] = useState<string[]>([]); // real progress lines, oldest first
  // "Find more like this": the first results are kept so "Back to first results" can restore them.
  const [original, setOriginal] = useState<ApiOk | null>(null);
  const [similarTo, setSimilarTo] = useState<string | null>(null);
  const [lastDone, setLastDone] = useState<ApiOk | null>(null); // what is on screen, kept during a similar search
  const [similarLoading, setSimilarLoading] = useState(false);
  const lastInput = useRef<{ location: string; description: string; nearby: boolean } | null>(null);
  const lastOpts = useRef<{ similarTo?: string } | undefined>(undefined);

  const formRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const loading = state.kind === "loading";

  // Bring results or errors into view.
  useEffect(() => {
    if (state.kind === "done" || state.kind === "error") {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // A similar search keeps the first results on screen; bring the loading panel into view.
    if (state.kind === "loading" && similarLoading) {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.kind]);

  function pickTile(starter: string) {
    // Fills the box only. It never submits.
    setDescription(starter);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => {
      const box = textareaRef.current;
      if (!box) return;
      box.focus({ preventScroll: true });
      box.setSelectionRange(starter.length, starter.length); // cursor at the end, ready to edit
    }, 0);
  }

  function backToFirst() {
    if (!original) return;
    setSimilarLoading(false);
    setLastDone(original);
    setState({ kind: "done", data: original });
    setOriginal(null);
    setSimilarTo(null);
    lastOpts.current = undefined;
  }

  async function search(opts?: { similarTo?: string }) {
    if (loading) return;
    lastOpts.current = opts;
    const similar = opts?.similarTo && lastInput.current ? opts.similarTo : null;
    // A similar-programs search reuses the location, toggle and description of the first search.
    const input = similar ? lastInput.current! : { location, description, nearby };
    if (!similar && location.trim().length < 2) {
      setState({ kind: "error", message: "Add a town or ZIP code so we know where to look.", retryable: false });
      return;
    }
    if (!similar && description.trim().length < 10) {
      setState({
        kind: "error",
        message: "Tell us a little more about what your family needs, like ages and what you're looking for.",
        retryable: false,
      });
      return;
    }
    if (!similar && description.length > MAX_DESCRIPTION) {
      setState({
        kind: "error",
        message: "That's a bit long. Please keep it under 1,500 characters, and leave out names.",
        retryable: false,
      });
      return;
    }

    setSimilarLoading(!!similar);
    if (similar) {
      // similarTo is set when the new results arrive, so the first list keeps its own heading.
      setOriginal(original ?? (state.kind === "done" ? state.data : null));
    } else {
      lastInput.current = input;
      setOriginal(null);
      setSimilarTo(null);
    }
    setState({ kind: "loading" });
    setSteps(["Planning searches…"]);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    const fail = (message: string, retryable: boolean) => setState({ kind: "error", message, retryable });
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        body: JSON.stringify({ ...input, similar_to: similar ?? undefined }),
        signal: controller.signal,
      });

      // Input errors (400) and anything that isn't a stream come back as plain JSON.
      if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("ndjson")) {
        const body = await res.json().catch(() => null);
        if (res.ok && body?.result) {
          if (similar) setSimilarTo(similar);
          setLastDone(body as ApiOk);
          setState({ kind: "done", data: body as ApiOk });
        } else {
          fail(
            body?.error?.message ?? "Something went wrong. Please try again.",
            res.status >= 500 || res.status === 404,
          );
        }
        return;
      }

      // NDJSON stream: step lines, then one result or error line.
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      const handle = (line: string) => {
        if (!line.trim()) return;
        let ev: { type: string; text?: string; data?: ApiOk; message?: string; code?: string; status?: number };
        try {
          ev = JSON.parse(line);
        } catch {
          return;
        }
        if (ev.type === "step" && ev.text) {
          setSteps((prev) => [...prev, ev.text!]);
        } else if (ev.type === "result" && ev.data) {
          finished = true;
          if (similar) setSimilarTo(similar);
          setLastDone(ev.data);
          setState({ kind: "done", data: ev.data });
        } else if (ev.type === "error") {
          finished = true;
          fail(ev.message ?? "Something went wrong. Please try again.", ev.code !== "NEED_MORE_INFO");
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        lines.forEach(handle);
      }
      handle(buffer);
      if (!finished) fail("We lost the connection before the results came back. Please try again.", true);
    } catch (e) {
      const timedOut = (e as Error).name === "AbortError";
      fail(
        timedOut ? "That took too long. Please try again." : "We couldn't connect. Check your internet and try again.",
        true,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // Results on screen: the new ones, or the first ones while a similar search loads.
  const shown: ApiOk | null =
    state.kind === "done" ? state.data : state.kind === "loading" && similarLoading ? lastDone : null;

  const sourceMap = new Map<string, SourceRef>(
    shown ? shown.sources.map((s) => [s.id, s]) : [],
  );

  return (
    <>
      {/* Form */}
      <div ref={formRef} id="search" className="mx-auto mt-10 max-w-3xl scroll-mt-24">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
          className="rounded-2xl bg-surface-card p-5 shadow-card ring-1 ring-line md:p-7"
        >
          <label htmlFor="location" className="block font-display text-sm font-bold">
            Where are you?
          </label>
          <input
            id="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Town or ZIP code, like Cary or 27513"
            autoComplete="off"
            className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
          />

          <div
            role="radiogroup"
            aria-label="Search area"
            className="mt-3 inline-flex rounded-full bg-line-soft p-1"
          >
            {[
              { label: "My town", value: false },
              { label: "My town and nearby", value: true },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                role="radio"
                aria-checked={nearby === o.value}
                onClick={() => setNearby(o.value)}
                className={`rounded-full px-4 py-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
                  nearby === o.value ? "bg-ink text-white" : "text-ink-soft hover:text-ink"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>

          <label htmlFor="description" className="mt-6 block font-display text-sm font-bold">
            Tell us about your family
          </label>
          <p className="mt-1 text-sm text-ink-soft">
            Include your kids&apos; ages, what you&apos;re looking for, your budget and when you&apos;re free. No
            names needed.
          </p>
          <textarea
            id="description"
            ref={textareaRef}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={5}
            className="mt-2 w-full rounded-xl border border-line px-4 py-3 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
          />
          <div className="mt-1 flex justify-between gap-4 text-xs text-ink-muted">
            <span>Please don&apos;t include names. We don&apos;t save what you type.</span>
            <span className={description.length > MAX_DESCRIPTION ? "font-semibold text-brand-coral" : ""}>
              {description.length}/{MAX_DESCRIPTION}
            </span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-5 w-full rounded-full bg-gradient-to-r from-purple-500 via-pink-500 to-orange-500 px-8 py-3 font-display text-base font-bold text-white shadow-[0_8px_24px_rgba(236,72,153,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 md:w-auto"
          >
            {loading ? "Searching..." : "Find resources"}
          </button>
        </form>
      </div>

      {/* Loading, errors and results */}
      <div ref={resultsRef} className="mx-auto max-w-3xl scroll-mt-24" aria-live="polite">
        {state.kind === "loading" && (
          <div className="mt-6 rounded-2xl bg-accent-cream p-6 ring-1 ring-line">
            <ul className="space-y-2" aria-label="Search progress">
              {[...steps].reverse().slice(0, MAX_STEP_LINES).map((line, i) => (
                <li
                  key={steps.length - i}
                  className={`flex items-center gap-3 text-sm ${
                    i === 0 ? "animate-pulse font-semibold text-ink" : "text-ink-muted"
                  }`}
                  style={i > 0 ? { opacity: Math.max(0.35, 0.8 - i * 0.12) } : undefined}
                >
                  <span aria-hidden>{i === 0 ? "●" : "✓"}</span>
                  <span className="min-w-0 break-words">{line}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-muted">This usually takes about 30 seconds.</p>
          </div>
        )}

        {state.kind === "error" && (
          <div role="alert" className="mt-6 rounded-2xl bg-accent-cream p-6 ring-1 ring-line">
            <p className="text-sm font-semibold">{state.message}</p>
            <button
              type="button"
              onClick={() => (state.retryable ? search(lastOpts.current) : setState({ kind: "idle" }))}
              className="mt-4 rounded-full bg-ink px-5 py-2.5 font-display text-sm font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
            >
              Try again
            </button>
            {original && (
              <button
                type="button"
                onClick={backToFirst}
                className="ml-3 text-sm font-semibold text-brand-blue underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                ← Back to first results
              </button>
            )}
          </div>
        )}

        {shown && (
          <section className="mt-8">
            {similarTo && original && (
              <button
                type="button"
                onClick={backToFirst}
                className="mb-3 text-sm font-semibold text-brand-blue underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                ← Back to first results
              </button>
            )}
            <h2 className="font-display text-2xl font-extrabold">
              {similarTo ? "More like this, cheaper first" : "What we found"}
            </h2>
            {similarTo && <p className="mt-1 text-sm text-ink-soft">Similar to: {similarTo}</p>}
            <p className="mt-2 text-sm text-ink-soft">{shown.result.needs_summary}</p>
            <p className="mt-1 text-xs text-ink-muted">
              {shown.searchedAround
                ? `We searched around ${shown.searchedAround}.`
                : `Searched: ${shown.towns.join(", ")}.`}
            </p>

            <div className="mt-5 space-y-5">
              {shown.result.recommendations.map((r) => (
                <ResultCard key={r.name} rec={r} sources={sourceMap} onFindSimilar={() => search({ similarTo: r.name })} />
              ))}
            </div>

            {shown.result.gaps.length > 0 && (
              <div className="mt-6 rounded-2xl bg-accent-cream p-5 ring-1 ring-line">
                <h3 className="font-display text-base font-extrabold">What we couldn&apos;t find</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                  {shown.result.gaps.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-5 text-xs text-ink-muted">{shown.result.disclaimer}</p>

            <details className="mt-3 text-xs text-ink-muted">
              <summary className="cursor-pointer font-semibold">How we searched</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {shown.queries.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </details>
          </section>
        )}
      </div>

      {/* How it works */}
      <section className="mx-auto mt-16 max-w-5xl" aria-labelledby="how">
        <h2 id="how" className="font-display text-2xl font-extrabold">
          How it works
        </h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map((text, i) => (
            <li key={text} className="flex gap-4 rounded-2xl bg-surface-card p-5 shadow-card ring-1 ring-line">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink font-display text-sm font-bold text-white">
                {i + 1}
              </span>
              <p className="text-sm text-ink-soft">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* What we can help with */}
      <section className="mx-auto mt-16 max-w-5xl" aria-labelledby="help">
        <h2 id="help" className="font-display text-2xl font-extrabold">
          What we can help with
        </h2>
        <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
          {HELP_TILES.map((t) => (
            <button
              key={t.title}
              type="button"
              onClick={() => pickTile(t.starter)}
              style={{ borderTopColor: CATEGORY_META[t.category].color }}
              className="rounded-2xl border-t-[3px] bg-surface-card p-4 text-left shadow-card ring-1 ring-line transition-shadow hover:shadow-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
            >
              <span className="block font-display text-base font-extrabold">{t.title}</span>
              <span className="mt-1 block text-sm text-ink-soft">{t.example}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
