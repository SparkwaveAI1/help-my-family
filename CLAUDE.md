# Help My Family

A parent enters their location and describes their family's needs in plain language. The app uses Claude and Tavily to research live local resources and returns personalized, sourced, actionable recommendations. It is a standalone companion to DoGoodNow (dogoodnow.info), a platform connecting volunteers, nonprofits and local organizations.

Contest build: Claude x Tavily Build Day. Submission is due at 2:30 PM ET. A complete, reliable product beats extra features.

## Stack
- Next.js (App Router) + TypeScript, Tailwind CSS v4, deployed on Vercel
- @anthropic-ai/sdk, @tavily/core, zod, lucide-react
- Fonts via next/font/google: Poppins (display) and Inter (body)

## Models
- claude-sonnet-5-5 for understanding the family's needs and for the final evaluation and recommendations.
- claude-haiku-5-5 for cheap side steps (for example shortening long page text).
- Control speed with output_config: { effort: "low" } for planning and "medium" for evaluation. Never send thinking: { type: "disabled" } and never use forced tool_choice ("any" or "tool"); both return a 400 on Sonnet 5.5. No assistant prefill.
- Get JSON with structured outputs: client.messages.parse with zodOutputFormat from @anthropic-ai/sdk/helpers/zod. If that helper clashes with the installed zod version, send output_config: { format: { type: "json_schema", schema } } built with z.toJSONSchema.
- Always check stop_reason before reading content. On "refusal" or "max_tokens", return a clear error to the UI.
- If result quality is weak, try claude-opus-5-5 for the evaluation step only (slower, costs more).

## Hard rules
- API keys are server-side only. ANTHROPIC_API_KEY and TAVILY_API_KEY are read only in route handlers and server modules. Never prefix them NEXT_PUBLIC_, never log them, never send them to the browser.
- Store no family information: no database, no localStorage of what the parent typed, no logging of request bodies. Process in memory, respond, forget.
- Never invent information. Every fact in a recommendation must come from a retrieved source. A missing fact is null, not a guess.
- Each fact carries a status: "verified" (stated on a retrieved page) or "needs_confirmation" (implied, old, or unclear). The UI shows the difference.
- Every recommendation links to at least one URL that Tavily actually returned. The server drops any recommendation whose source URL is not in the retrieved set.
- Give no medical, legal or financial advice beyond pointing to the program and its own words.
- Do not add authentication, payments, persistent storage, maps or DoGoodNow integration until every acceptance criterion passes.
- Errors are handled: friendly message, retry button, never a blank screen or stack trace.

## Pipeline (POST /api/search, code in lib/pipeline/)
1. understand.ts: one Claude call returns the needs profile and 4 to 6 search queries.
2. research.ts: 4 to 6 narrow queries plus official-sites queries (one per named activity, else the strongest query; includeDomains from lib/officialDomains.ts), all in parallel with searchDepth "advanced", maxResults 10, timeRange "year"; dedupe by URL; extract the top 5 pages. Test mode (HMF_TEST_MODE=1 or mode "test"): 3 queries, basic depth, 5 results, one official-sites query only when an activity is named, no extract, dev cache in .cache/tavily. Full details in docs/plan.md.
3. recommend.ts: one Claude call turns the sources into recommendations that match lib/schema.ts.
4. validate.ts: drops recommendations whose URLs were not retrieved; caps the list at 8.
Target: about 30 seconds typical, 60 seconds hard limit (export const maxDuration = 60).

## Design
Match DoGoodNow: warm cream-to-mint page gradient, Poppins extrabold headings, Inter body, ink #0f172a text, white rounded-2xl cards with a soft ring, pill buttons (ink background, white bold text), brand green #22c55e and blue #2563eb, purple-pink-orange gradient for the one hero accent. Tokens live in app/globals.css under @theme.

## Definition of done
- Every scenario in docs/scenarios.md returns at least 3 useful recommendations with real source links.
- The deployed app works with no developer help.
- Layout works on desktop and on a 375px-wide phone.
- Clear messages for empty input, no results, timeouts and API failures.
- Deployed on Vercel and ready to demo.

## Working style
- Small steps; run npm run build before each deploy.
- Ask before adding any dependency not listed above.
