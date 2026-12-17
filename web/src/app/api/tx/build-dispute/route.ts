import { NextResponse } from "next/server";
import { z } from "zod";
import { buildDisputeTx } from "@/lib/chain/build-tx";
import { readAttestation, STATUS } from "@/lib/chain/registry";
import { sha256Hex } from "@/lib/crypto/hash";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  address: z.string().min(40).max(60),
  attestationId: z.string().regex(/^\d+$/),
  evidence: z.string().min(20).max(4000),
});

export async function POST(req: Request) {
  const limit = rateLimit(`build-dispute:${clientKey(req)}`, 10, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const attestationId = BigInt(parsed.data.attestationId);
  const attestation = await readAttestation(attestationId).catch(() => null);
  if (!attestation) {
    return NextResponse.json({ error: "attestation not found" }, { status: 404 });
  }
  if (attestation.status !== STATUS.ACTIVE) {
    return NextResponse.json({ error: "this attestation is not active" }, { status: 409 });
  }
  if (Number(attestation.expiresAt) * 1000 <= Date.now()) {
    return NextResponse.json({ error: "the challenge window for this attestation has closed" }, { status: 409 });
  }

  const evidenceHash = sha256Hex(parsed.data.evidence);
  try {
    const built = await buildDisputeTx({
      address: parsed.data.address,
      attestationId,
      evidenceHashHex: evidenceHash,
    });
    return NextResponse.json({ xdr: built.xdr, bond: built.bond.toString(), evidenceHash });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "could not build the transaction" },
      { status: 400 },
    );
  }
}
