import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addressFromNative,
  bytesToHex,
  POOL_METHODS,
  validateInvokeXdr,
  type PoolAction,
} from "@/lib/chain/build-tx";
import { submitSignedXdr } from "@/lib/chain/rpc";
import { getConfig } from "@/lib/config";
import { createDispute } from "@/lib/db/repo";
import { ensureAttestationRow } from "@/lib/chain/ensure-attestation";
import { sha256Hex } from "@/lib/crypto/hash";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;

const schema = z.object({
  signedXdr: z.string().min(100),
  address: z.string().min(40).max(60),
  kind: z.enum(["dispute", "pool"]),
  attestationId: z.string().regex(/^\d+$/).optional(),
  evidence: z.string().min(20).max(4000).optional(),
  action: z.enum(["deposit", "borrow", "repay", "withdraw"]).optional(),
});

export async function POST(req: Request) {
  const limit = rateLimit(`tx-submit:${clientKey(req)}`, 20, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const cfg = getConfig();
  const body = parsed.data;

  try {
    if (body.kind === "dispute") {
      if (!body.attestationId || !body.evidence) {
        return NextResponse.json({ error: "attestationId and evidence are required" }, { status: 400 });
      }
      const validated = validateInvokeXdr(body.signedXdr, {
        source: body.address,
        contractId: cfg.REGISTRY_CONTRACT_ID,
        functionName: "dispute",
      });
      const [disputerRaw, attIdRaw, bondRaw, hashRaw] = [
        validated.args[0],
        validated.args[1],
        validated.args[2],
        validated.args[3],
      ];
      if (addressFromNative(disputerRaw) !== body.address) {
        throw new Error("disputer argument does not match the connected wallet");
      }
      if (BigInt(attIdRaw as bigint).toString() !== body.attestationId) {
        throw new Error("attestation argument does not match");
      }
      const expectedHash = sha256Hex(body.evidence);
      if (bytesToHex(hashRaw) !== expectedHash) {
        throw new Error("evidence hash in the transaction does not match the submitted evidence");
      }

      await ensureAttestationRow(BigInt(body.attestationId));
      const submitted = await submitSignedXdr(body.signedXdr);
      const disputeId = Number(submitted.returnValue ?? 0);
      if (!disputeId) throw new Error("the transaction did not return a dispute id");
      await createDispute({
        id: disputeId,
        attestationId: Number(body.attestationId),
        disputer: body.address,
        bond: BigInt(bondRaw as bigint).toString(),
        evidenceHash: expectedHash,
        evidenceText: body.evidence,
        txHash: submitted.hash,
      });
      return NextResponse.json({ txHash: submitted.hash, disputeId, ledger: submitted.ledger });
    }

    if (!body.action) {
      return NextResponse.json({ error: "action is required" }, { status: 400 });
    }
    validateInvokeXdr(body.signedXdr, {
      source: body.address,
      contractId: cfg.POOL_CONTRACT_ID,
      functionName: POOL_METHODS[body.action as PoolAction],
    });
    const submitted = await submitSignedXdr(body.signedXdr);
    return NextResponse.json({ txHash: submitted.hash, ledger: submitted.ledger });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "submission failed" },
      { status: 400 },
    );
  }
}
