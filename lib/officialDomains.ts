// Official sites per area, checked by web search on Dec 12 2026.
// Subdomains are listed separately: it isn't confirmed includeDomains covers them.

const BY_AREA: { match: RegExp; domains: string[] }[] = [
  {
    match: /\bcary\b/,
    // Cary is in Wake County: county libraries (wake.gov) and Wake schools (wcpss.net) apply too.
    domains: [
      "carync.gov",
      "townofcary.org",
      "classweb.townofcary.org",
      "teamsideline.com",
      "wake.gov",
      "wakegov.com",
      "wcpss.net",
    ],
  },
  {
    match: /\b(wake|raleigh)\b/,
    domains: ["wake.gov", "wakegov.com", "raleighnc.gov", "wcpss.net"],
  },
  {
    match: /\bdurham\b/,
    domains: ["dprplaymore.org", "dconc.gov", "durhamcountylibrary.org", "dpsnc.net", "durhamnc.gov"],
  },
  {
    match: /\b(chapel hill|orange|carrboro|hillsborough)\b/,
    domains: ["chapelhillnc.gov", "chapelhillpubliclibrary.org", "orangecountync.gov", "chccs.org"],
  },
  // Other Triangle towns (verified to resolve; a few answer bots with "Access Denied").
  { match: /\bapex\b/, domains: ["apexnc.org"] },
  { match: /\bmorrisville\b/, domains: ["morrisvillenc.gov"] },
  { match: /\bholly springs\b/, domains: ["hollyspringsnc.gov"] },
  { match: /\bfuquay-varina\b/, domains: ["fuquay-varina.org"] },
  { match: /\bgarner\b/, domains: ["garnernc.gov"] },
  { match: /\bwake forest\b/, domains: ["wakeforestnc.gov"] },
  { match: /\bknightdale\b/, domains: ["knightdalenc.gov"] },
  { match: /\brolesville\b/, domains: ["rolesvillenc.gov"] },
  { match: /\b(chatham|pittsboro|siler city)\b/, domains: ["chathamcountync.gov"] },
  { match: /\bpittsboro\b/, domains: ["pittsboronc.gov"] },
  { match: /\bsiler city\b/, domains: ["silercity.org"] },
  { match: /\b(johnston|clayton|smithfield|selma|benson|four oaks|kenly)\b/, domains: ["johnstonnc.com"] },
  { match: /\bclayton\b/, domains: ["townofclaytonnc.org"] },
  { match: /\bhillsborough\b/, domains: ["hillsboroughnc.gov"] },
];

// Always added: statewide services plus Triangle-wide youth programs
// (YMCA financial assistance, Boys & Girls Clubs).
export const STATEWIDE_DOMAINS = [
  "ncdhhs.gov",
  "ncchildcare.ncdhhs.gov",
  "nc211.org",
  "childcareservices.org",
  "foodshuttle.org",
  "foodbankcenc.org",
  "ymcatriangle.org",
  "bgcdurham.org",
];

// Directory and listing sites: ranked below a program's own page.
export const DIRECTORY_DOMAINS = [
  "care.com",
  "eventbrite.com",
  "yelp.com",
  "sensorysearch.com",
  "mommypoppins.com",
  "winnie.com",
  "sittercity.com",
  "campnavigator.com",
  "pantries.org",
  "foodpantries.org",
];

export function officialDomainsFor(...areaText: (string | null | undefined | string[])[]): string[] {
  const text = areaText.flat().filter(Boolean).join(" ").toLowerCase();
  const out = new Set<string>();
  for (const area of BY_AREA) {
    if (area.match.test(text)) area.domains.forEach((d) => out.add(d));
  }
  STATEWIDE_DOMAINS.forEach((d) => out.add(d));
  return [...out];
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function matches(host: string, domain: string): boolean {
  return host === domain || host.endsWith("." + domain);
}

export function isOfficialUrl(url: string, domains: string[]): boolean {
  const host = hostOf(url);
  // Listed domains, or a North Carolina government site (nc.gov, wakegov-style names end in nc.gov).
  // Not any .gov: a Nevada county site is not an official source for a family in Cary.
  return domains.some((d) => matches(host, d)) || /(^|\.)nc\.gov$/.test(host);
}

export function isDirectoryUrl(url: string): boolean {
  const host = hostOf(url);
  return DIRECTORY_DOMAINS.some((d) => matches(host, d));
}
