# Help My Family

**Live site: https://help-my-family.vercel.app**

A parent types their town or ZIP and describes their family's needs in plain language. Help My Family researches live local resources and returns a short, sourced list: costs, ages, dates, financial help, and one clear next step for each. It is a standalone companion to [DoGoodNow](https://dogoodnow.info). Built for the Claude x Tavily Build Day.

## How it works

1. **Understand (Claude):** `claude-sonnet-5-5` turns the description into a needs profile and 4 to 6 narrow search queries that name the town, the specific activities and cost help (free, low cost, scholarship, financial assistance).
2. **Research (Tavily):** the queries run in parallel, plus official-sites searches limited to town, county, library, school and state domains. The best pages are extracted and read in full.
3. **Evaluate (Claude):** the model uses only the numbered sources. Each fact is marked **Verified** (stated on a retrieved page) or **Confirm first** (old, implied or unclear). A missing fact is left empty, never guessed.
4. **Validate (server):** drops anything citing a source that wasn't retrieved, anything outside the allowed towns or North Carolina, downgrades "not listed" values from Verified, merges duplicates and caps the list.

Location uses a built-in table of Triangle ZIPs and towns (`lib/areas.ts`), with an optional "My town and nearby" search. No map or geocoding service.

## Privacy

Nothing a parent types is stored or logged: no database, no local storage. Requests are processed in memory and forgotten. API keys are used only in server code.

## Run it locally

Developed and deployed on Node 26 (the scripts use `process.loadEnvFile`, so use a recent Node).

```bash
npm install
```

Create `.env.local` (never commit it) with these variable names:

```text
ANTHROPIC_API_KEY=
TAVILY_API_KEY=
HMF_TEST_MODE=1
```

`HMF_TEST_MODE=1` keeps development cheap: 3 basic searches, no page extraction, and a local cache in `.cache/tavily/`. Leave it unset for full quality (also what production uses).

```bash
npm run dev            # http://localhost:3000
npm run build          # production build
npx tsx scripts/smoke.ts            # checks both API keys
npx tsx scripts/run-scenarios.ts    # runs the test scenarios in docs/scenarios.md (add --full for full mode)
npx tsx scripts/test-location.ts    # location, validation and integration checks
```

## Stack

Next.js (App Router), TypeScript, Tailwind CSS v4, `@anthropic-ai/sdk`, `@tavily/core`, zod, deployed on Vercel. Planning notes are in `docs/`.
