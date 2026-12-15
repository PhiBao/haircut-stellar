import type { RawReport } from "@/lib/llm/schema";
import { CONFIDENCE_RANK } from "@/lib/llm/schema";

/**
 * Deterministic bounds. The model proposes, the code decides.
 * - haircut clamped to [0, 8000]
 * - liquidation value derived from reference value and haircut
 * - max LTV <= 100% - haircut - 5% buffer, and <= 9500
 * - any red flag caps LTV at 5000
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

  // Policy caps: the model's LTV is bounded by the severity of the risks it found.
  const highRisks = raw.risk_factors.filter((r) => r.severity === "high");
  if (highRisks.length > 0) maxLtv = Math.min(maxLtv, 6000);
  const blocking = new Set(["ISSUER_CONTROL", "TRANSFER_RESTRICTION"]);
  if (highRisks.some((r) => blocking.has(r.code))) maxLtv = Math.min(maxLtv, 5000);
  if (raw.red_flags.length > 0) maxLtv = Math.min(maxLtv, 4000);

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

export function bpsToPercent(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}
