// Triangle towns and ZIP codes (Wake, Durham, Orange, Chatham, Johnston).
// No map or geocoding service: a ZIP or a typed town name is matched against this table.
// Written from general knowledge, not an official ZIP database. A few ZIPs straddle two towns
// and are listed under the main one. Anything missing falls back to Claude's reading of the
// location (see resolveLocation and the "We searched around" note).

export type Area = {
  town: string;
  county: string;
  nearbyTowns: string[]; // 3 to 4 neighboring towns, closest first
};

type TownEntry = Area & { zips: string[] };

export const TOWN_ENTRIES: TownEntry[] = [
  // Wake County
  { town: "Raleigh", county: "Wake", nearbyTowns: ["Cary", "Garner", "Knightdale", "Wake Forest"],
    zips: ["27601", "27603", "27604", "27605", "27606", "27607", "27608", "27609", "27610", "27612", "27613", "27614", "27615", "27616", "27617"] },
  { town: "Cary", county: "Wake", nearbyTowns: ["Morrisville", "Apex", "Raleigh"],
    zips: ["27511", "27513", "27518", "27519"] },
  { town: "Apex", county: "Wake", nearbyTowns: ["Cary", "Holly Springs", "Fuquay-Varina", "Morrisville"],
    zips: ["27502", "27523", "27539"] },
  { town: "Morrisville", county: "Wake", nearbyTowns: ["Cary", "Apex", "Raleigh", "Durham"],
    zips: ["27560"] },
  { town: "Holly Springs", county: "Wake", nearbyTowns: ["Apex", "Fuquay-Varina", "Cary", "Garner"],
    zips: ["27540"] },
  { town: "Fuquay-Varina", county: "Wake", nearbyTowns: ["Holly Springs", "Apex", "Garner"],
    zips: ["27526"] },
  { town: "Garner", county: "Wake", nearbyTowns: ["Raleigh", "Clayton", "Fuquay-Varina", "Knightdale"],
    zips: ["27529"] },
  { town: "Knightdale", county: "Wake", nearbyTowns: ["Raleigh", "Wendell", "Garner", "Rolesville"],
    zips: ["27545"] },
  { town: "Wendell", county: "Wake", nearbyTowns: ["Knightdale", "Zebulon", "Rolesville", "Clayton"],
    zips: ["27591"] },
  { town: "Zebulon", county: "Wake", nearbyTowns: ["Wendell", "Knightdale", "Rolesville"],
    zips: ["27597"] },
  { town: "Rolesville", county: "Wake", nearbyTowns: ["Wake Forest", "Knightdale", "Wendell", "Raleigh"],
    zips: ["27571"] },
  { town: "Wake Forest", county: "Wake", nearbyTowns: ["Rolesville", "Raleigh", "Knightdale"],
    zips: ["27587"] },

  // Durham County
  { town: "Durham", county: "Durham", nearbyTowns: ["Chapel Hill", "Morrisville", "Raleigh", "Hillsborough"],
    zips: ["27701", "27703", "27704", "27705", "27707", "27712", "27713"] },
  { town: "Research Triangle Park", county: "Durham", nearbyTowns: ["Durham", "Morrisville", "Cary", "Raleigh"],
    zips: ["27709"] },

  // Orange County
  { town: "Chapel Hill", county: "Orange", nearbyTowns: ["Carrboro", "Durham", "Hillsborough", "Pittsboro"],
    zips: ["27514", "27516", "27517"] },
  { town: "Carrboro", county: "Orange", nearbyTowns: ["Chapel Hill", "Hillsborough", "Durham"],
    zips: ["27510"] },
  { town: "Hillsborough", county: "Orange", nearbyTowns: ["Chapel Hill", "Carrboro", "Durham"],
    zips: ["27278"] },

  // Chatham County
  { town: "Pittsboro", county: "Chatham", nearbyTowns: ["Chapel Hill", "Siler City", "Carrboro"],
    zips: ["27312"] },
  { town: "Siler City", county: "Chatham", nearbyTowns: ["Pittsboro", "Chapel Hill"],
    zips: ["27344"] },

  // Johnston County
  { town: "Clayton", county: "Johnston", nearbyTowns: ["Garner", "Smithfield", "Wendell", "Raleigh"],
    zips: ["27520", "27527"] },
  { town: "Smithfield", county: "Johnston", nearbyTowns: ["Clayton", "Selma", "Benson", "Four Oaks"],
    zips: ["27577"] },
  { town: "Selma", county: "Johnston", nearbyTowns: ["Smithfield", "Clayton", "Kenly"],
    zips: ["27576"] },
  { town: "Benson", county: "Johnston", nearbyTowns: ["Smithfield", "Four Oaks", "Selma"],
    zips: ["27504"] },
  { town: "Four Oaks", county: "Johnston", nearbyTowns: ["Benson", "Smithfield", "Selma"],
    zips: ["27524"] },
  { town: "Kenly", county: "Johnston", nearbyTowns: ["Selma", "Smithfield"],
    zips: ["27542"] },
];

// The ZIP table: each ZIP maps to { town, county, nearbyTowns }.
export const ZIP_TABLE: Record<string, Area> = {};
for (const { zips, ...area } of TOWN_ENTRIES) {
  for (const zip of zips) ZIP_TABLE[zip] = area;
}

const TOWN_TABLE = new Map<string, Area>(
  TOWN_ENTRIES.map(({ zips: _zips, ...area }) => [normalizeTown(area.town), area]),
);

// "Cary, NC" / "cary nc" / "Town of Cary" -> "cary"
export function normalizeTown(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(north carolina|nc)\b/g, " ")
    .replace(/\b(town|city|village) of\b/g, " ")
    .replace(/[^a-z\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type ResolvedLocation =
  | { known: true; area: Area; by: "zip" | "town" }
  | { known: false };

// Accepts a ZIP ("27513", "Cary 27513") or a typed town ("Cary", "cary, nc").
export function resolveLocation(input: string): ResolvedLocation {
  const zip = input.match(/\b\d{5}\b/)?.[0];
  if (zip && ZIP_TABLE[zip]) return { known: true, area: ZIP_TABLE[zip], by: "zip" };

  const text = " " + normalizeTown(input) + " ";
  // Longest names first so "Wake Forest" is matched before anything shorter.
  const names = [...TOWN_TABLE.keys()].sort((a, b) => b.length - a.length);
  for (const name of names) {
    if (text.includes(" " + name + " ")) {
      return { known: true, area: TOWN_TABLE.get(name)!, by: "town" };
    }
  }
  return { known: false };
}

// The towns a search may cover: the family's town, plus neighbors when "nearby" is on.
export function searchTowns(area: Area, nearby: boolean): string[] {
  return nearby ? [area.town, ...area.nearbyTowns] : [area.town];
}

// Counties for a set of towns (used to pick official domains).
export function countiesFor(towns: string[]): string[] {
  const out = new Set<string>();
  for (const t of towns) {
    const a = TOWN_TABLE.get(normalizeTown(t));
    if (a) out.add(a.county);
  }
  return [...out];
}

export function sameTown(a: string, b: string): boolean {
  return normalizeTown(a) === normalizeTown(b);
}
