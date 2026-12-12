import { z } from "zod";
import { runSearch } from "@/lib/pipeline";
import { PipelineError, type PipelineErrorCode } from "@/lib/pipeline/errors";

export const maxDuration = 60;

const Body = z.object({
  location: z.string().trim().min(2, "Add a town or ZIP code.").max(100, "That location is too long."),
  description: z
    .string()
    .trim()
    .min(10, "Tell us a little more about what your family needs.")
    .max(1500, "That's too long. Please keep it under 1,500 characters, and leave out names."),
  nearby: z.boolean().optional().default(false), // false = "My town", true = "My town and nearby"
});

const STATUS: Record<PipelineErrorCode, number> = {
  NEED_MORE_INFO: 400,
  NO_RESULTS: 404,
  SEARCH_UNAVAILABLE: 502,
  AI_UNAVAILABLE: 502,
  AI_REFUSED: 502,
  AI_TRUNCATED: 502,
  TIMEOUT: 504,
};

function fail(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

// Nothing the parent typed is logged or stored.
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return fail(400, "BAD_INPUT", "We couldn't read that request. Please try again.");
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return fail(400, "BAD_INPUT", parsed.error.issues[0]?.message ?? "Please check what you entered.");
  }

  try {
    const out = await runSearch({
      ...parsed.data,
      mode: process.env.HMF_TEST_MODE === "1" ? "test" : "full",
    });
    return Response.json({
      result: out.result,
      sources: out.sources,
      queries: out.queries,
      towns: out.towns,
      searchedAround: out.searchedAround,
      creditsEstimate: out.creditsEstimate,
    });
  } catch (e) {
    if (e instanceof PipelineError) return fail(STATUS[e.code], e.code, e.message);
    return fail(500, "UNKNOWN", "Something went wrong on our side. Please try again.");
  }
}
