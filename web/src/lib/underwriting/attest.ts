import { getAssetById, getRun, latestRun, setRunStatus, upsertAttestation } from "@/lib/db/repo";
import { readConfig, readLatest } from "@/lib/chain/registry";
import { attestOnChain } from "@/lib/chain/registry-write";
import { getConfig } from "@/lib/config";
import type { RawReport } from "@/lib/llm/schema";
import type { ReportPayload } from "@/lib/underwriting/run";

export type AttestResult = { txHash: string; attestationId: number; ledger?: number };

const CONFIDENCE: Record<RawReport["confidence"], number> = { low: 0, medium: 1, high: 2 };

export async function attestRun(
  assetId: string,
  runId?: string,
  opts: { capability?: string; allowAdmin?: boolean } = {},
): Promise<AttestResult> {
  const cfg = getConfig();
  const asset = await getAssetById(assetId);
  if (!asset) throw new Error("asset not found");

  const run = runId ? await getRun(runId) : await latestRun(assetId);
  if (!run) throw new Error("no underwriting run found");
  if (run.status === "attested") throw new Error("this run is already attested");
  if (!opts.allowAdmin && (!opts.capability || opts.capability !== run.capability)) {
    throw new Error("missing or invalid publish capability for this run");
  }

  const payload = run.payload as ReportPayload;
  const report = payload.output;
  if (!report) throw new Error("run payload has no report");

  const nav = BigInt(Math.round(report.reference_value * 1_000_0000));
  const liquidation = BigInt(Math.round(report.liquidation_value * 1_000_0000));
  if (nav <= 0n || liquidation <= 0n || liquidation > nav) {
    throw new Error("report values are not attestable");
  }

  const chainConfig = await readConfig();
  const stake = chainConfig?.minStake ?? 500_000_000n;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = BigInt(now + 30 * 86_400);

  const submitted = await attestOnChain({
    underwriterPublic: cfg.UNDERWRITER_PUBLIC,
    assetSac: asset.sac_address,
    payloadHashHex: run.payload_hash,
    nav,
    liquidationValue: liquidation,
    maxLtvBps: report.max_ltv_bps,
    confidence: CONFIDENCE[report.confidence],
    expiresAt,
    stake,
  });

  const latest = await readLatest(asset.sac_address);
  if (!latest) throw new Error("attestation submitted but not readable");

  await upsertAttestation({
    id: Number(latest.id),
    assetId: asset.id,
    runId: run.id,
    underwriter: cfg.UNDERWRITER_PUBLIC,
    stakeAmount: stake.toString(),
    txHash: submitted.txHash,
    ledger: submitted.ledger ?? null,
    expiresAt: new Date(Number(latest.expiresAt) * 1000),
    status: "active",
  });
  await setRunStatus(run.id, "attested");

  return { txHash: submitted.txHash, attestationId: Number(latest.id), ledger: submitted.ledger };
}
