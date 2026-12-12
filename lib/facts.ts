// One rule, used by the server (validate.ts) and the card, for "this field has no real value".

// A value that says the thing is missing: "not listed", "not yet published", "no price listed",
// "TBD", "see price table", "check the website"...
const ABSENCE =
  /\b(not|isn'?t|aren'?t|wasn'?t|weren'?t|never)\b[^.;]{0,25}\b(listed|published|available|provided|stated|specified|posted|announced|offered|given|shown|found|mentioned|confirmed|known|set|clear)\b|\b(no|without)\b[^.;]{0,25}\b(info|information|details?|price|prices|pricing|cost|costs|fees?|dates?|schedule|times?|contact|listing)\b[^.;]{0,20}\b(listed|published|available|provided|found|given|shown)\b|\b(tbd|tba|to be (determined|announced)|unknown|unavailable|n\/a|coming soon|not applicable)\b|^\s*see\b[^.;]{0,30}\b(table|chart|page|below|above|site|website|link|details|list)\b|^\s*(check|visit|contact|call|ask)\b[^.;]{0,30}\b(website|site|page|for (pricing|details|cost|prices|rates|info|information))\b/i;

// True when the value says something is missing (any length).
export function saysNotAvailable(value: string | null | undefined): boolean {
  return !!value && ABSENCE.test(value);
}

// True when the field has no real value: null, empty, or just "Not listed" and the like.
// A longer sentence that mixes real information with an absence keeps its text (one tag).
export function isAbsentValue(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return true;
  const v = value.trim();
  if (v === "") return true;
  return v.length <= 60 && ABSENCE.test(v);
}
