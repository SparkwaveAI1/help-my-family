import { normalizeTown } from "@/lib/areas";
import type { Fact, Recommendation, SearchResult, Source } from "@/lib/schema";

export type ValidationReport = {
  unknownSource: number;
  outOfArea: number;
  duplicates: number;
};

const AREA_WIDE = /\b(county|statewide|state|online|virtual|nationwide|regional|triangle)\b/;

function isAreaWide(town: string): boolean {
  return AREA_WIDE.test(normalizeTown(town));
}

function cleanFact(f: Fact, valid: Set<string>): Fact {
  const idOk = f.source_id !== null && valid.has(f.source_id);
  const source_id = idOk ? f.source_id : null;
  // "verified" needs a real source and a value.
  const verified = f.status === "verified" && source_id !== null && f.value !== null;
  return { value: f.value, source_id, status: verified ? "verified" : "needs_confirmation" };
}

function cleanRec(r: Recommendation, valid: Set<string>): Recommendation {
  return {
    ...r,
    location: cleanFact(r.location, valid),
    cost: cleanFact(r.cost, valid),
    ages: cleanFact(r.ages, valid),
    dates_deadlines: cleanFact(r.dates_deadlines, valid),
    eligibility: cleanFact(r.eligibility, valid),
    contact: {
      phone: cleanFact(r.contact.phone, valid),
      email: cleanFact(r.contact.email, valid),
      website: cleanFact(r.contact.website, valid),
    },
  };
}

const nameKey = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * - drops recommendations citing source ids that were not retrieved
 * - drops recommendations located in a town outside allowedTowns (empty list = no restriction)
 * - merges duplicates by name, sorts by match_score, caps at 8
 */
export function validate(
  result: SearchResult,
  sources: Source[],
  allowedTowns: string[],
): { result: SearchResult; report: ValidationReport } {
  const report: ValidationReport = { unknownSource: 0, outOfArea: 0, duplicates: 0 };
  const valid = new Set(sources.map((s) => s.id));
  const allowed = new Set(allowedTowns.map(normalizeTown));

  const kept = new Map<string, Recommendation>();
  for (const raw of result.recommendations) {
    const ids = raw.source_ids.filter((id) => valid.has(id));
    if (ids.length === 0) {
      report.unknownSource++;
      continue;
    }
    if (
      allowed.size > 0 &&
      raw.town &&
      !isAreaWide(raw.town) &&
      !allowed.has(normalizeTown(raw.town))
    ) {
      report.outOfArea++;
      continue;
    }
    const rec = cleanRec({ ...raw, source_ids: ids }, valid);
    const key = nameKey(rec.name);
    const prev = kept.get(key);
    if (prev) {
      report.duplicates++;
      const best = rec.match_score > prev.match_score ? rec : prev;
      kept.set(key, { ...best, source_ids: [...new Set([...prev.source_ids, ...rec.source_ids])] });
    } else {
      kept.set(key, rec);
    }
  }

  const recommendations = [...kept.values()]
    .sort((a, b) => b.match_score - a.match_score)
    .slice(0, 8);

  return { result: { ...result, recommendations }, report };
}
