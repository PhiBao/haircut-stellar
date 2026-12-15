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

export function parseReportJson(text: string): RawReport {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "");
  const json = JSON.parse(cleaned);
  return RawReportSchema.parse(json);
}
