import { ExternalLink } from "lucide-react";
import { CATEGORY_META } from "@/lib/categories";
import { isAbsentValue } from "@/lib/facts";
import type { Fact, Recommendation } from "@/lib/schema";

export type SourceRef = { id: string; url: string; title: string };

function Badge({ status }: { status: Fact["status"] }) {
  return status === "verified" ? (
    <span className="rounded-full bg-verified-soft px-2 py-0.5 text-[11px] font-semibold text-verified">
      Verified
    </span>
  ) : (
    <span className="rounded-full bg-confirm-soft px-2 py-0.5 text-[11px] font-semibold text-confirm">
      Confirm first
    </span>
  );
}

function FactRow({
  label,
  fact,
  town,
  aid,
}: {
  label: string;
  fact: Fact;
  town?: string | null;
  aid?: Fact;
}) {
  const hasAid = !!aid && !isAbsentValue(aid.value);
  // No real value (null, empty, "Not listed", "see price table"): shown as "Not listed", no tag.
  const missing = isAbsentValue(fact.value);
  const isUrl = !missing && /^https?:\/\//i.test(fact.value!);
  return (
    <div className="min-w-0">
      <dt className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {label}
        {!missing && <Badge status={fact.status} />}
        {hasAid && (
          <span className="rounded-full bg-[#e0f2fe] px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-brand-blue">
            Financial help available
          </span>
        )}
      </dt>
      <dd className="mt-1 break-words text-sm text-ink">
        {missing ? (
          <span className="text-ink-muted">Not listed</span>
        ) : isUrl ? (
          <a href={fact.value!} target="_blank" rel="noopener noreferrer" className="text-brand-blue underline">
            {fact.value}
          </a>
        ) : (
          fact.value
        )}
        {town && (
          <span className="ml-1 rounded-full bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink-soft">
            {town}
          </span>
        )}
      </dd>
    </div>
  );
}

export default function ResultCard({
  rec,
  sources,
  onFindSimilar,
}: {
  rec: Recommendation;
  sources: Map<string, SourceRef>;
  onFindSimilar?: () => void;
}) {
  const meta = CATEGORY_META[rec.category];
  const cited = rec.source_ids.map((id) => sources.get(id)).filter((s): s is SourceRef => !!s);
  const contacts: [string, Fact][] = [
    ["Phone", rec.contact.phone],
    ["Email", rec.contact.email],
    ["Website", rec.contact.website],
  ];

  return (
    <article className="rounded-2xl bg-surface-card p-5 shadow-card ring-1 ring-line transition-shadow hover:shadow-card-hover md:p-7">
      <span
        className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
        style={{ color: meta.color, backgroundColor: meta.bg }}
      >
        <span aria-hidden>{meta.emoji}</span> {meta.label}
      </span>
      <h3 className="mt-3 font-display text-lg font-extrabold">{rec.name}</h3>
      <p className="mt-1 text-sm text-ink-soft">{rec.description}</p>

      <p className="mt-4 text-sm">
        <span className="font-semibold">Why it fits: </span>
        {rec.why_it_matches}
      </p>

      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <FactRow label="Cost" fact={rec.cost} aid={rec.financial_aid} />
        {!isAbsentValue(rec.financial_aid.value) && <FactRow label="Financial help" fact={rec.financial_aid} />}
        <FactRow label="Ages" fact={rec.ages} />
        <FactRow label="Dates and deadlines" fact={rec.dates_deadlines} />
        <FactRow label="Eligibility" fact={rec.eligibility} />
        <FactRow label="Location" fact={rec.location} town={rec.town} />
        {contacts.map(([label, f]) => (
          <FactRow key={label} label={label} fact={f} />
        ))}
      </dl>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {cited[0] ? (
          <a
            href={cited[0].url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-center font-display text-sm font-bold text-white hover:bg-ink/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue sm:w-auto"
          >
            {rec.next_action}
            <ExternalLink size={14} aria-hidden />
          </a>
        ) : (
          <p className="text-sm font-semibold">{rec.next_action}</p>
        )}
      </div>

      {onFindSimilar && (
        <button
          type="button"
          onClick={onFindSimilar}
          className="mt-4 rounded-full border border-line bg-white px-4 py-2 font-display text-xs font-bold text-ink hover:bg-line-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        >
          Find more like this
        </button>
      )}

      {cited.length > 0 && (
        <ol className="mt-4 space-y-1 text-xs text-ink-soft">
          {cited.map((s, i) => (
            <li key={s.id} className="break-words">
              <span className="font-semibold">{i + 1}.</span>{" "}
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand-blue underline">
                {s.title || s.url}
              </a>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
