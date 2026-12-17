import { getAttestation, listAssets, upsertAttestation, type AttestationRow } from "@/lib/db/repo";
import { readAttestation, statusName } from "./registry";

/**
 * Ensures a DB row exists for an on-chain attestation (FK target for disputes).
 * Attestations created outside the app (CLI, tests) have no row until indexed here.
 */
export async function ensureAttestationRow(attestationId: bigint): Promise<AttestationRow> {
  const existing = await getAttestation(Number(attestationId)).catch(() => null);
  if (existing) return existing;

  const chain = await readAttestation(attestationId).catch(() => null);
  if (!chain) throw new Error("attestation not found on-chain");

  const assets = await listAssets();
  const asset = assets.find((a) => a.sac_address === chain.asset);
  if (!asset) throw new Error("asset for this attestation is not indexed");

  return upsertAttestation({
    id: Number(chain.id),
    assetId: asset.id,
    runId: null,
    underwriter: chain.underwriter,
    stakeAmount: chain.stake.toString(),
    txHash: "",
    ledger: null,
    expiresAt: new Date(Number(chain.expiresAt) * 1000),
    status: statusName(chain.status),
  });
}
