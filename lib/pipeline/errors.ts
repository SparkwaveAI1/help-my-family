export type PipelineErrorCode =
  | "NEED_MORE_INFO"
  | "NO_RESULTS"
  | "SEARCH_UNAVAILABLE"
  | "AI_UNAVAILABLE"
  | "AI_REFUSED"
  | "AI_TRUNCATED"
  | "TIMEOUT";

// Messages are written for the parent; never include user input or keys.
const MESSAGES: Record<PipelineErrorCode, string> = {
  NEED_MORE_INFO: "Could you add a town and what you're looking for?",
  NO_RESULTS: "We couldn't find good matches. Try adding more detail or a nearby town.",
  SEARCH_UNAVAILABLE: "We couldn't reach our search service. Try again in a minute.",
  AI_UNAVAILABLE: "Something went wrong while we were checking what fits. Please try again.",
  AI_REFUSED: "We couldn't process that request. Try rewording it.",
  AI_TRUNCATED: "That took more room than we had. Try a shorter description.",
  TIMEOUT: "That took too long. Please try again.",
};

export class PipelineError extends Error {
  code: PipelineErrorCode;
  constructor(code: PipelineErrorCode) {
    super(MESSAGES[code]);
    this.code = code;
  }
}
