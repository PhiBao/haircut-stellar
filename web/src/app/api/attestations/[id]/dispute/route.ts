import { NextResponse } from "next/server";
import { getAttestation, getAssetById, createDispute, getDispute } from "@/lib/db/repo";
import { sha256Hex } from "@/lib/crypto/hash";
import { disputeOnChain } from "@/lib/chain/dispute";
import { ensureAttestationRow } from "@/lib/chain/ensure-attestation";
import { getConfig } from "@/lib/config";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const limit = rateLimit(`dispute:${clientKey(req)}`, 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "too many challenges", retryAfter: limit.retryAfter }, { status: 429 });
  }

  const { id } = await params;
  const attestationId = Number(id);
  if (!Number.isFinite(attestationId)) {
    return NextResponse.json({ error: "invalid attestation id" }, { status: 400 });
  }

  let body: { evidence?: string } = {};
  try {
    body = (await req.json()) as { evidence?: string };
  } catch {
    body = {};
  }
  await ensureAttestationRow(BigInt(attestationId)).catch(() => null);
  const evidence = (body.evidence ?? "").trim();
  if (evidence.length < 20) {
    return NextResponse.json({ error: "evidence must be at least 20 characters" }, { status: 400 });
  }
  if (evidence.length > 4000) {
    return NextResponse.json({ error: "evidence is too long" }, { status: 400 });
  }

  const cfg = getConfig();
  if (!cfg.DEMO_USER_SECRET || !cfg.DEMO_USER_PUBLIC) {
    return NextResponse.json({ error: "demo challenger is not configured" }, { status: 503 });
  }

  const existing = await getDispute(attestationId).catch(() => null);
  if (existing) {
    return NextResponse.json({ error: "this attestation is already disputed" }, { status: 409 });
  }

  const row = await getAttestation(attestationId).catch(() => null);
  if (!row) return NextResponse.json({ error: "attestation not found" }, { status: 404 });
  const asset = await getAssetById(row.asset_id).catch(() => null);
  if (!asset) return NextResponse.json({ error: "asset not found" }, { status: 404 });

  await ensureAttestationRow(BigInt(attestationId)).catch(() => null);
  const evidenceHash = sha256Hex(evidence);
  const bond = 1_000_000_000n;

  try {
    const res = await disputeOnChain({
      challengerPublic: cfg.DEMO_USER_PUBLIC,
      challengerSecret: cfg.DEMO_USER_SECRET,
      attestationId: BigInt(attestationId),
      bond,
      evidenceHashHex: evidenceHash,
    });
    await createDispute({
      id: res.disputeId,
      attestationId,
      disputer: cfg.DEMO_USER_PUBLIC,
      bond: bond.toString(),
      evidenceHash,
      evidenceText: evidence,
      txHash: res.txHash,
    });
    return NextResponse.json({
      disputeId: res.disputeId,
      txHash: res.txHash,
      ledger: res.ledger,
      mode: "demo-challenger",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "dispute failed" },
      { status: 502 },
    );
  }
}
