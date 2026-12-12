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

// A value that says the thing is missing is an absence, not a verified fact.
// Matches "not listed", "not yet published", "not available", "no price listed", "TBD", "unknown"...
const ABSENCE =
  /\b(not|isn'?t|aren'?t|wasn'?t|weren'?t|never)\b[^.;]{0,25}\b(listed|published|available|provided|stated|specified|posted|announced|offered|given|shown|found|mentioned|confirmed|known|set|clear)\b|\b(no|without)\b[^.;]{0,25}\b(info|information|details?|price|prices|pricing|cost|costs|fees?|dates?|schedule|times?|contact|listing)\b[^.;]{0,20}\b(listed|published|available|provided|found|given|shown)\b|\b(tbd|tba|to be (determined|announced)|unknown|unavailable|n\/a|coming soon|not applicable)\b/i;

export function saysNotAvailable(value: string | null): boolean {
  return value !== null && ABSENCE.test(value);
}

function cleanFact(f: Fact, valid: Set<string>): Fact {
  const idOk = f.source_id !== null && valid.has(f.source_id);
  const source_id = idOk ? f.source_id : null;
  // "verified" needs a real source and a real value (not "not listed", "not yet published"...).
  const verified =
    f.status === "verified" && source_id !== null && f.value !== null && !saysNotAvailable(f.value);
  return { value: f.value, source_id, status: verified ? "verified" : "needs_confirmation" };
}

// Financial aid is "Offered" (a short note) or "Not listed" (value null). Never a guess:
// a note that itself says "not listed", "none" or "no aid" counts as not listed.
const NO_AID = /^\s*(none|no|n\/a|no (financial )?(aid|assistance|help|scholarships?))\b/i;
function cleanAid(f: Fact, valid: Set<string>): Fact {
  const cleaned = cleanFact(f, valid);
  if (cleaned.value !== null && (saysNotAvailable(cleaned.value) || NO_AID.test(cleaned.value))) {
    return { value: null, source_id: null, status: "needs_confirmation" };
  }
  return cleaned;
}

function cleanRec(r: Recommendation, valid: Set<string>): Recommendation {
  return {
    ...r,
    location: cleanFact(r.location, valid),
    cost: cleanFact(r.cost, valid),
    financial_aid: cleanAid(r.financial_aid, valid),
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
