import { getConfig } from "@/lib/config";

export type ChatMessage = { role: "system" | "user"; content: string };

export class LlmError extends Error {
  code: "not_configured" | "http" | "timeout" | "empty";
  constructor(code: LlmError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export async function chatJson(messages: ChatMessage[]): Promise<string> {
  const cfg = getConfig();
  if (!cfg.LLM_API_KEY) {
    throw new LlmError("not_configured", "LLM_API_KEY is not configured");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(`${cfg.LLM_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.LLM_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.LLM_MODEL,
        temperature: 0.2,
        max_tokens: 2000,
        response_format: { type: "json_object" },
        messages,
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new LlmError("http", `LLM HTTP ${res.status}: ${text.slice(0, 240)}`);
    }
    const data = JSON.parse(text) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new LlmError("empty", "LLM returned an empty completion");
    return content;
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new LlmError("timeout", "LLM request timed out after 45s");
    }
    const cause = (err as { cause?: { message?: string; code?: string } })?.cause;
    const detail = cause?.message ?? cause?.code ?? "";
    throw new LlmError(
      "http",
      `${err instanceof Error ? err.message : "LLM request failed"}${detail ? ` (${detail})` : ""}`,
    );
  } finally {
    clearTimeout(timer);
  }
}
