import { NextResponse } from "next/server";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const cfg = getConfig();
  const probe = new URL(req.url).searchParams.get("probe");
  if (!cfg.LLM_API_KEY) {
    return NextResponse.json({ ok: false, error: "LLM_API_KEY is not set", base: cfg.LLM_BASE_URL });
  }
  if (probe === "chat") {
    try {
      const res = await fetch(`${cfg.LLM_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.LLM_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: cfg.LLM_MODEL,
          temperature: 0.2,
          max_tokens: 200,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Return JSON only." },
            { role: "user", content: 'Return {"ok": true}.' },
          ],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      const text = await res.text();
      return NextResponse.json({ ok: res.ok, status: res.status, sample: text.slice(0, 200) });
    } catch (err) {
      const e = err as { message?: string; cause?: { message?: string; code?: string } };
      return NextResponse.json({ ok: false, error: e.message, cause: e.cause?.message ?? e.cause?.code ?? null });
    }
  }

  try {
    const res = await fetch(`${cfg.LLM_BASE_URL.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${cfg.LLM_API_KEY}` },
      signal: AbortSignal.timeout(15_000),
    });
    return NextResponse.json({
      ok: res.ok,
      status: res.status,
      base: cfg.LLM_BASE_URL,
      model: cfg.LLM_MODEL,
    });
  } catch (err) {
    const e = err as { message?: string; cause?: { message?: string; code?: string } };
    return NextResponseSafe({
      ok: false,
      error: e.message ?? "fetch failed",
      cause: e.cause?.message ?? e.cause?.code ?? null,
      base: cfg.LLM_BASE_URL,
      model: cfg.LLM_MODEL,
    });
  }
}

function NextResponseSafe(body: unknown) {
  return NextResponse.json(body, { status: 200 });
}
