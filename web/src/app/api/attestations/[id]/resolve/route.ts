import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { resolveOnChain } from "@/lib/chain/resolve";
import { getAttestation, getDisputeByAttestation, resolveDispute, upsertAttestation } from "@/lib/db/repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const unauthorized = requireAdmin(req);
  if (unauthorized) return unauthorized;

  const { id } = await params;
  const attestationId = Number(id);
  if (!Number.isFinite(attestationId)) {
    return NextResponse.json({ error: "invalid attestation id" }, { status: 400 });
  }

  let body: { uphold?: boolean } = {};
  try {
    body = (await req.json()) as { uphold?: boolean };
  } catch {
    body = {};
  }
  if (typeof body.uphold !== "boolean") {
    return NextResponse.json({ error: "uphold must be true or false" }, { status: 400 });
  }

  const dispute = await getDisputeByAttestation(attestationId).catch(() => null);
  if (!dispute) return NextResponse.json({ error: "no open dispute" }, { status: 404 });
  if (dispute.status !== "open") {
    return NextResponse.json({ error: "dispute already resolved" }, { status: 409 });
  }

  try {
    const res = await resolveOnChain(BigInt(attestationId), body.uphold);
    const status = body.uphold ? "rejected" : "upheld";
    await resolveDispute(dispute.id, res.txHash, status);
    const row = await getAttestation(attestationId).catch(() => null);
    if (row) {
      await upsertAttestation({
        id: attestationId,
        assetId: row.asset_id,
        runId: row.run_id,
        underwriter: row.underwriter,
        stakeAmount: row.stake_amount,
        txHash: row.tx_hash,
        ledger: row.ledger,
        expiresAt: row.expires_at,
        status: body.uphold ? "active" : "slashed",
      });
    }
    return NextResponse.json({ txHash: res.txHash, ledger: res.ledger, status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "resolution failed" },
      { status: 502 },
    );
  }
}
