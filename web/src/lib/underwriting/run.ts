import { chatJson } from "@/lib/llm/client";
import { SYSTEM_PROMPT, buildUserPrompt, type AssetFactsForPrompt } from "@/lib/llm/prompt";
import { parseReportJson, type RawReport } from "@/lib/llm/schema";
import { canonicalHash } from "@/lib/crypto/hash";
import { applyClamps } from "./clamp";

export type UnderwritingInput = {
  asset: {
    name: string;
    assetCode: string;
    issuer: string;
    sacAddress: string;
  };
  facts: AssetFactsForPrompt;
  documents: { filename: string; text: string }[];
};

export type ReportPayload = {
  version: 1;
  asset: UnderwritingInput["asset"];
  facts: AssetFactsForPrompt;
  documents: { filename: string; sha256: string }[];
  output: RawReport;
  model: string;
  created_at: string;
};

export type UnderwritingResult = {
  report: RawReport;
  payload: ReportPayload;
  payloadHash: string;
  model: string;
};

export type Generate = (messages: { role: "system" | "user"; content: string }[]) => Promise<string>;

const MAX_DOC_CHARS = 40_000;

export async function runUnderwriting(
  input: UnderwritingInput,
  opts: { generate?: Generate; now?: Date } = {},
): Promise<UnderwritingResult> {
  const generate = opts.generate ?? chatJson;
  const now = opts.now ?? new Date();

  const texts = input.documents.map((d) => d.text.slice(0, MAX_DOC_CHARS));
  const totalText = texts.join("\n").length;
  const userPrompt = buildUserPrompt(input.facts, texts);

  let raw: RawReport | null = null;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const content = await generate([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ]);
      raw = parseReportJson(content);
      break;
    } catch (err) {
      lastError = err;
    }
  }
  if (!raw) {
    throw new Error(
      `underwriting failed: ${lastError instanceof Error ? lastError.message : "invalid model output"}`,
    );
  }

  const report = applyClamps(raw, {
    documentCount: input.documents.length,
    textLength: totalText,
  });

  const payload: ReportPayload = {
    version: 1,
    asset: input.asset,
    facts: input.facts,
    documents: input.documents.map((d) => ({
      filename: d.filename,
      sha256: canonicalHash(d.text),
    })),
    output: report,
    model: process.env.LLM_MODEL ?? "openai/gpt-5.4-mini",
    created_at: now.toISOString(),
  };

  return {
    report,
    payload,
    payloadHash: canonicalHash(payload),
    model: payload.model,
  };
}
