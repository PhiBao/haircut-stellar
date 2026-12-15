"use server";

import { attestRun } from "@/lib/underwriting/attest";

export async function publishAttestation(assetId: string, runId: string, capability: string) {
  try {
    const result = await attestRun(assetId, runId, { capability });
    return { ok: true as const, txHash: result.txHash, attestationId: result.attestationId };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "attestation failed" };
  }
}
