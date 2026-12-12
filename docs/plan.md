## Pipeline design

Three network rounds keep a full search near 30 to 40 seconds: one Claude call to understand and plan, parallel Tavily searches plus one extract, one Claude call to evaluate and write. Result quality comes mostly from how the app asks Tavily, so the settings below are deliberate.

1. **Understand and plan** (claude-sonnet-5-5, effort low, about 5 to 8 s): from location plus description, return the needs profile (categories, children's ages, budget, schedule, transport, language, urgency), the family's town and county, and 4 to 6 narrow queries. Each query names the town or county plus "NC", one need, the ages, and a word like "registration", "free", "schedule" or "2026". Example: "free toddler storytime Cary NC library", "Cary youth soccer registration spring 2027 ages 7".
2. **Open searches** (Tavily, all in parallel): `search(query, { searchDepth: "advanced", maxResults: 10, topic: "general", country: "united states", timeRange: "year", timeout: 20 })`. Advanced depth costs 2 credits instead of 1 but returns much better matched passages; 10 results per query gives Claude more to choose from; timeRange "year" keeps last year's camp listings out.
3. **Official-sites search** (Tavily, in the same parallel batch): the strongest query again, with `includeDomains` set to the official domains for the family's area from `lib/officialDomains.ts` (town, county, library, school system, state services).
4. **Merge and read the best pages:** dedupe by URL, keep the top 20 by score, number them s1, s2... Then `extract(top5Urls, { extractDepth: "basic", format: "markdown", query: <needs summary>, chunksPerSource: 3, timeout: 15 })` on the 5 best links, preferring official and program pages. Snippets often miss the cost, ages and deadlines; the full page has them. Trim each page to about 6,000 characters. If extract fails, carry on with snippets.
5. **Evaluate and recommend** (claude-sonnet-5-5, effort medium, about 15 to 20 s): input is the profile plus the numbered sources. Claude drops anything without a real source, merges duplicates, and marks any detail it couldn't confirm as needs\_confirmation. Output matches the schema below.
6. **Validate on the server** (instant): map source ids to URLs, drop anything citing an id that wasn't retrieved, sort by match, cap at 8.

### Official domains starter list (lib/officialDomains.ts)

Checked by web search on Dec 12 before kickoff: every domain below is the real official site and returned current family program pages. Two changes from the first draft: Cary's current site is carync.gov (townofcary.org still runs class registration), and Durham's parks department lives on dprplaymore.org, while durhamnc.gov returned mostly old budget PDFs. Subdomains are listed separately because it isn't confirmed that `includeDomains` covers them.

| Area | Domains | Family pages seen |
| --- | --- | --- |
| Cary | carync.gov, townofcary.org, classweb.townofcary.org, teamsideline.com | Swim in Cary, Sports, parks registration, Cary youth league listings |
| Wake County and Raleigh | wake.gov, raleighnc.gov, wcpss.net | Library family storytimes, Triple P parenting, Raleigh youth athletics and after-school (CAPS), school before and after care |
| Durham | dprplaymore.org, dconc.gov, durhamcountylibrary.org, dpsnc.net, durhamnc.gov | After School and School-Age Care, county child care services, library events calendar, school before and after care |
| Chapel Hill and Orange County | chapelhillnc.gov, orangecountync.gov, chccs.org | Fall 2026 recreation program guide, Child Care Subsidy, elementary after-school program |
| Statewide and regional (always add) | ncdhhs.gov, ncchildcare.ncdhhs.gov, nc211.org, childcareservices.org, foodshuttle.org, foodbankcenc.org | Infant-Toddler Program and CDSA directory, child care help "How to Apply" and "Do I Qualify?", 211 food and benefits pages, child care referral, 2026 food resources guide (English and Spanish), food bank |

### Credits and test mode

By Tavily's published prices, a full search is 6 to 7 advanced searches at 2 credits each plus 1 to 2 credits for extracting 5 pages, so about 13 to 16 credits. Budget 20 to 30 per full search to be safe; with 1,000 credits that is still about 35 full searches.

Test mode keeps development cheap. It turns on when `HMF_TEST_MODE=1` is in `.env.local` (never on Vercel), or when a script passes `mode: "test"`:

- 3 queries instead of 4 to 6, `searchDepth: "basic"`, `maxResults: 5`, no official-sites search, no extract: about 3 credits per run.
- A dev cache: in test mode, Tavily responses for the scenario inputs are saved to `.cache/tavily/` (gitignored, local only) and reused, so rerunning the Claude steps costs no Tavily credits. Delete the folder to refresh. This holds only the made-up test scenarios, never real family input, and is off in production.
- The script and the API response both report the estimated Tavily credits used.

### Tavily parameter names

Checked against Tavily's JavaScript SDK reference today. The JS SDK (`@tavily/core`) uses camelCase: `searchDepth`, `maxResults`, `timeRange`, `includeDomains`, `includeRawContent`, `extractDepth`, `chunksPerSource`. Tavily's REST API and Python SDK use snake\_case for the same options (`search_depth`, `max_results`, `time_range`, `include_domains`). Use the camelCase names in this Next.js app. Extract takes at most 20 URLs per call, and the JS docs show the response field as both `failedResults` and `failed_results`, so read whichever exists.

### Timeouts and failures

| Step | Timeout | If it fails |
| --- | --- | --- |
| Understand | 20 s | Return "Could you add a town and what you're looking for?" |
| One Tavily search | 20 s | Skip that query; continue if at least 2 succeeded |
| All searches fail | none left | "We couldn't reach our search service. Try again in a minute." |
| Extract | 15 s | Use search snippets instead |
| Recommend | 35 s | One retry with fewer sources, then a clear error |
| Whole request | 60 s | Client shows a timeout message with a Try again button |

The input form needs only two fields: location (town or ZIP) and "Tell us about your family". Reject descriptions over 1,500 characters and tell the parent not to include names.

While it runs, the UI shows the current stage ("Understanding your needs", "Searching local sources", "Checking what fits"). The simple way is a timed sequence of messages; the better way is NDJSON streaming of stage events from the route, only if time allows.

### Output schema (lib/schema.ts)

```ts
import { z } from "zod";

export const Fact = z.object({
  value: z.string().nullable(),            // null when the sources don't say
  status: z.enum(["verified", "needs_confirmation"]),
  source_id: z.string().nullable(),        // e.g. "s3"
});

export const Category = z.enum([
  "activities", "sports_recreation", "education", "free_affordable",
  "childcare", "development_social", "financial_community", "parent_support",
]);

export const Recommendation = z.object({
  name: z.string(),                        // organization or program
  category: Category,
  description: z.string(),
  why_it_matches: z.string(),              // tied to what the parent said
  location: Fact,
  cost: Fact,
  ages: Fact,
  dates_deadlines: Fact,
  eligibility: Fact,
  contact: z.object({ phone: Fact, email: Fact, website: Fact }),
  source_ids: z.array(z.string()).min(1),
  next_action: z.string(),                 // one concrete step, e.g. "Register online by Jan 9"
  match_score: z.number().min(0).max(1),
});

export const SearchResult = z.object({
  needs_summary: z.string(),               // no names, no health details repeated back
  recommendations: z.array(Recommendation).max(8),
  gaps: z.array(z.string()),               // needs with no good source found
  disclaimer: z.string(),                  // "Details change; confirm with each program."
});
```

The route returns `SearchResult` plus `sources: { id, url, title }[]` and `queries: string[]`, so the UI can show links and "how we searched".

### Evaluation prompt rules (put these in the system prompt of step 5)

- Use only the numbered sources. If a field isn't in them, set value null.
- "verified" means the source states it plainly and it looks current. Anything older than this season, inferred, or from a directory site rather than the program's own page is "needs\_confirmation".
- Rank by fit with the family's stated needs, budget, ages and schedule. Prefer free or low-cost options when money is tight.
- Write for a busy parent: plain words, short sentences, one clear next step each.
- No diagnosis, eligibility promises or legal advice; quote the program's own criteria.
- Rank a program's own page and official town, county, library, school and state pages above directory and listing sites (Care.com, pantry directories, camp aggregators, news roundups). Facts that come only from a directory site are needs\_confirmation.
- Drop results for places outside North Carolina (for example Durham, Ontario, or a Cary outside NC).

### Low-cost activities focus

- Understand step: when the family mentions activities, sports, art, music, STEM or learning, cost is a priority even if unsaid. At least one query per need says "free" or "low cost", and one says "scholarship" or "financial aid" (parks and rec fee assistance, YMCA financial assistance, Boys & Girls Club). Test mode always keeps the scholarship query among its 3.
- Official-sites search: each area's list covers town parks and recreation, library calendars and school district pages (see lib/officialDomains.ts), plus ymcatriangle.org and bgcdurham.org for every area.
- Evaluation rules (add to the system prompt in step 5):
  - When two options fit equally, rank the cheaper one higher.
  - Always fill the cost fact. If a program offers reduced fees or scholarships, say so in why_it_matches and mark that fact needs_confirmation unless the source states it plainly.
- Result schema: unchanged except the new category `arts_music` ("Arts and music").
- Step 9 UI: every card shows cost. Under the search form, four quick-start pills fill the textarea (editable before searching): "Low-cost sports" -> "Affordable sports for my kids, ages 7 and 10, weekends."; "Art and music" -> "Low-cost art or music classes for my 9-year-old."; "Learning and STEM" -> "Free or cheap STEM or tutoring programs for my 12-year-old."; "Free family fun" -> "Free things to do this weekend with a toddler and a 6-year-old."

### Location handling (no map or geocoding)

- `lib/areas.ts` maps Triangle ZIPs (Wake, Durham, Orange, Chatham, Johnston) to `{ town, county, nearbyTowns }`; a typed town name matches the same entries. `resolveLocation(input)` returns the entry or `{ known: false }`.
- Unknown ZIP or town: Claude's reading of the location is used (home town only) and the response sets `searchedAround`; the results page says "We searched around [town]".
- `runSearch({ location, description, mode, nearby })`: `nearby` false = "My town" (default), true = "My town and nearby". Queries and the official-sites search use the home town, or the town plus `nearbyTowns`, and their counties.
- Evaluate and validate: programs located in a town outside the allowed set (or outside NC) are dropped. County-wide, statewide and online programs (`town: null`) are kept. The Recommendation schema gains `town: string | null`.
- Step 8 route: accept `nearby: boolean` (default false) and return `searchedAround` and `towns`.
- Step 9 UI: a two-option toggle under the location field ("My town" default, "My town and nearby"); a "We searched around [town]" note when `searchedAround` is set; every card shows the program's town next to Location.
- Tests: `npx tsx scripts/test-location.ts` (unit checks are free; two integration checks run in test mode).

### Named activities (soccer gap fix)

- The needs profile lists `specific_activities` (for example "soccer", "swim", "robotics"). Each one gets at least one open query naming the activity plus the town and NC.
- Official-sites queries: one per named activity (up to 2 in full mode), written as "<activity> <town> NC parks and recreation registration", with `includeDomains` set to the area's official sites (carync.gov and townofcary.org for Cary, dprplaymore.org for Durham, and so on). With no named activity, full mode repeats the strongest query as before.
- Test mode now runs one official-sites query (basic depth) when an activity is named, so about 4 credits instead of 3. It also picks queries per named activity first, then the scholarship query.

### Financial aid

- Each recommendation has `financial_aid` (a Fact): value is a short note only when a source says scholarships, sliding-scale fees, fee assistance or reduced fees are offered; null otherwise, shown as "Not listed". Same Verified / Confirm first rule as other facts; validate.ts nulls notes like "none" or "not listed".
- Understand writes one query for the main paid activity or care need with "scholarship", "financial assistance" or "reduced fees" plus the town and activity.
- Evaluate treats a paid program that offers aid as a fit for a budget-limited family and says so in why_it_matches.
- Card: a "Financial help available" pill next to Cost when financial_aid has a value, with the note and its badge under the cost.
