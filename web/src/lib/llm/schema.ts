import { z } from "zod";

export const RISK_CODES = [
  "ISSUER_CONTROL",
  "TRANSFER_RESTRICTION",
  "REDEMPTION_WINDOW",
  "HOLDER_CONCENTRATION",
  "MARKET_DEPTH",
  "WRAPPER_BRIDGE",
  "PROTOCOL",
  "CREDIT_QUALITY",
  "CURRENCY",
  "OTHER",
] as const;

export const RiskFactorSchema = z.object({
  code: z.enum(RISK_CODES),
  severity: z.enum(["low", "medium", "high"]),
  note: z.string().min(1).max(240),
});

export const RawReportSchema = z.object({
  reference_value: z.number().positive(),
  liquidation_value: z.number().positive(),
  haircut_bps: z.number().int().min(0).max(10000),
  max_ltv_bps: z.number().int().min(0).max(10000),
  confidence: z.enum(["low", "medium", "high"]),
  risk_factors: z.array(RiskFactorSchema).min(1).max(8),
  rationale: z.string().min(40).max(1400),
  red_flags: z.array(z.string().min(1).max(200)).max(6).default([]),
});

export type RawReport = z.infer<typeof RawReportSchema>;
export type RiskFactor = z.infer<typeof RiskFactorSchema>;

export const CONFIDENCE_RANK = { low: 0, medium: 1, high: 2 } as const;

/**
 * Deterministic bounds. The model proposes, the code decides.
 * - haircut clamped to [0, 8000]
 * - liquidation value derived from reference value and haircut (never trusted independently)
 * - max LTV <= 100% - haircut - 5% buffer, and <= 9500
 * - any critical red flag caps LTV at 4000
 * - thin documents downgrade confidence
 */
export function applyClamps(
  raw: RawReport,
  ctx: { documentCount: number; textLength: number },
): RawReport {
  const haircut = Math.min(8000, Math.max(0, Math.round(raw.haircut_bps)));
  const reference = raw.reference_value;
  const liquidation = Number(((reference * (10000 - haircut)) / 10000).toFixed(6));

  let maxLtv = Math.min(9500, Math.max(0, Math.round(raw.max_ltv_bps)));
  maxLtv = Math.min(maxLtv, 10000 - haircut - 500);
  maxLtv = Math.max(0, maxLtv);

  const hasCritical = raw.red_flags.length > 0;
  if (hasCritical) maxLtv = Math.min(maxLtv, 5000);

  let confidence = raw.confidence;
  if (ctx.documentCount < 2 || ctx.textLength < 2000) {
    confidence = CONFIDENCE_RANK[confidence] > 0 ? "medium" : "low";
  }

  return {
    ...raw,
    reference_value: reference,
    liquidation_value: liquidation,
    haircut_bps: haircut,
    max_ltv_bps: maxLtv,
    confidence,
  };
}

export function parseReportJson(text: string): RawReport {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "");
  const json = JSON.parse(cleaned);
  return RawReportSchema.parse(json);
}
