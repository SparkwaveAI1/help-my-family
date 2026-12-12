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
  // "Find more like this": the program name to find similar programs for (one line, short).
  similar_to: z
    .string()
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(150))
    .optional(),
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

  const mode = process.env.HMF_TEST_MODE === "1" ? "test" : "full";
  const payload = (out: Awaited<ReturnType<typeof runSearch>>) => ({
    result: out.result,
    sources: out.sources,
    queries: out.queries,
    towns: out.towns,
    searchedAround: out.searchedAround,
    creditsEstimate: out.creditsEstimate,
  });

  // Streaming (NDJSON): one JSON object per line. Used when the page asks for it.
  //   {"type":"step","text":"..."} ... then {"type":"result","data":{...}} or {"type":"error",...}
  if (req.headers.get("accept")?.includes("application/x-ndjson")) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        try {
          const out = await runSearch({
            ...parsed.data,
            similarTo: parsed.data.similar_to,
            mode,
            onProgress: (text) => send({ type: "step", text }),
          });
          send({ type: "result", data: payload(out) });
        } catch (e) {
          if (e instanceof PipelineError) {
            send({ type: "error", status: STATUS[e.code], code: e.code, message: e.message });
          } else {
            send({
              type: "error",
              status: 500,
              code: "UNKNOWN",
              message: "Something went wrong on our side. Please try again.",
            });
          }
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  try {
    return Response.json(payload(await runSearch({ ...parsed.data, similarTo: parsed.data.similar_to, mode })));
  } catch (e) {
    if (e instanceof PipelineError) return fail(STATUS[e.code], e.code, e.message);
    return fail(500, "UNKNOWN", "Something went wrong on our side. Please try again.");
  }
}
