import Anthropic from "@anthropic-ai/sdk";
import { tavily } from "@tavily/core";

process.loadEnvFile(".env.local");

function errMsg(e: unknown): string {
  const err = e as { status?: number; message?: string };
  return `${err.status ? `[${err.status}] ` : ""}${err.message ?? String(e)}`;
}

async function main() {
  try {
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 20,
      messages: [{ role: "user", content: 'Reply with exactly: ok' }],
    });
    const block = msg.content.find((b) => b.type === "text");
    console.log("Claude OK:", block && "text" in block ? block.text : msg.stop_reason);
  } catch (e) {
    console.log("Claude ERROR:", errMsg(e));
  }

  try {
    const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });
    const res = await tvly.search("Cary NC library storytime", {
      searchDepth: "basic",
      maxResults: 3,
    });
    console.log("Tavily OK:");
    for (const r of res.results) console.log(" -", r.title);
  } catch (e) {
    console.log("Tavily ERROR:", errMsg(e));
  }
}

main();
