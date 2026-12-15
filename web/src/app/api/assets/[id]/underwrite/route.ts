import { NextResponse } from "next/server";
import { getAssetById, latestRun, listDocumentCiphertexts, createRun } from "@/lib/db/repo";
import { open } from "@/lib/crypto/encrypt";
import { extractPdfText, DocumentError } from "@/lib/documents/extract";
import { getAssetFacts } from "@/lib/chain/asset-facts";
import { runUnderwriting } from "@/lib/underwriting/run";
import { getConfig, hasLlm } from "@/lib/config";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const limit = rateLimit(`underwrite:${clientKey(req)}`, 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "too many underwriting runs", retryAfter: limit.retryAfter },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const asset = await getAssetById(id).catch(() => null);
  if (!asset) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (!hasLlm()) {
    const existing = await latestRun(asset.id);
    if (existing) {
      return NextResponse.json({
        mode: "demo",
        runId: existing.id,
        report: (existing.payload as { output?: unknown }).output ?? null,
        payloadHash: existing.payload_hash,
      });
    }
    return NextResponse.json(
      {
        error:
          "Live underwriting requires LLM_API_KEY. Seeded assets return their stored report in demo mode.",
        code: "llm_not_configured",
      },
      { status: 409 },
    );
  }

  const cfg = getConfig();
  try {
    const ciphertexts = await listDocumentCiphertexts(asset.id);
    if (ciphertexts.length === 0) {
      return NextResponse.json({ error: "this asset has no documents" }, { status: 400 });
    }

    const documents: { filename: string; text: string }[] = [];
    for (const doc of ciphertexts) {
      const buffer = open({
        ciphertext: Buffer.from(doc.ciphertext),
        iv: Buffer.from(doc.iv),
        tag: Buffer.from(doc.tag),
      });
      const extracted = await extractPdfText(buffer);
      documents.push({ filename: doc.filename, text: extracted.text });
    }

    const facts = await getAssetFacts({
      name: asset.name,
      assetCode: asset.asset_code ?? cfg.COLLATERAL_ASSET_CODE,
      issuer: asset.asset_issuer ?? cfg.COLLATERAL_ASSET_ISSUER,
      sacAddress: asset.sac_address,
    });

    const result = await runUnderwriting({
      asset: {
        name: asset.name,
        assetCode: asset.asset_code ?? cfg.COLLATERAL_ASSET_CODE,
        issuer: asset.asset_issuer ?? cfg.COLLATERAL_ASSET_ISSUER,
        sacAddress: asset.sac_address,
      },
      facts,
      documents,
    });

    const run = await createRun({
      assetId: asset.id,
      payload: result.payload,
      payloadHash: result.payloadHash,
      model: result.model,
    });

    return NextResponse.json({
      mode: "live",
      runId: run.id,
      publishToken: run.capability,
      report: result.report,
      payloadHash: result.payloadHash,
      model: result.model,
    });
  } catch (err) {
    const message =
      err instanceof DocumentError
        ? err.message
        : err instanceof Error
          ? err.message
          : "underwriting failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
