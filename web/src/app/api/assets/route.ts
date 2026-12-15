import { NextResponse } from "next/server";
import { z } from "zod";
import { addDocument, createAsset, listAssets } from "@/lib/db/repo";
import { DocumentError, MAX_BYTES, MAX_DOCUMENTS, extractPdfText } from "@/lib/documents/extract";
import { seal } from "@/lib/crypto/encrypt";
import { sha256Hex } from "@/lib/crypto/hash";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const fieldsSchema = z.object({
  name: z.string().min(2).max(120),
  issuerName: z.string().max(120).optional(),
  assetCode: z.string().min(1).max(12).optional(),
  assetIssuer: z.string().min(40).max(60).optional(),
  sacAddress: z.string().min(40).max(60),
});

export async function GET() {
  try {
    const assets = await listAssets();
    return NextResponse.json({ assets });
  } catch {
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const limit = rateLimit(`assets:${clientKey(req)}`, 10, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "too many requests", retryAfter: limit.retryAfter },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "expected multipart/form-data" }, { status: 400 });
  }

  const parsed = fieldsSchema.safeParse({
    name: form.get("name"),
    issuerName: form.get("issuerName") ?? undefined,
    assetCode: form.get("assetCode") ?? undefined,
    assetIssuer: form.get("assetIssuer") ?? undefined,
    sacAddress: form.get("sacAddress"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid fields", details: parsed.error.flatten() }, { status: 400 });
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "at least one PDF is required" }, { status: 400 });
  }
  if (files.length > MAX_DOCUMENTS) {
    return NextResponse.json({ error: `at most ${MAX_DOCUMENTS} documents` }, { status: 400 });
  }

  const prepared: { filename: string; mime: string; sha256: string; sealed: ReturnType<typeof seal> }[] = [];
  for (const file of files) {
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: `${file.name} is larger than 10MB` }, { status: 413 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    try {
      await extractPdfText(buffer);
    } catch (err) {
      const message = err instanceof DocumentError ? err.message : "could not read the PDF";
      return NextResponse.json({ error: `${file.name}: ${message}` }, { status: 400 });
    }
    prepared.push({
      filename: file.name,
      mime: file.type || "application/pdf",
      sha256: sha256Hex(buffer),
      sealed: seal(buffer),
    });
  }

  try {
    const asset = await createAsset({
      name: parsed.data.name,
      issuerName: parsed.data.issuerName,
      assetCode: parsed.data.assetCode,
      assetIssuer: parsed.data.assetIssuer,
      sacAddress: parsed.data.sacAddress,
    });
    for (const doc of prepared) {
      await addDocument({
        assetId: asset.id,
        filename: doc.filename,
        mime: doc.mime,
        sha256: doc.sha256,
        ciphertext: doc.sealed.ciphertext,
        iv: doc.sealed.iv,
        tag: doc.sealed.tag,
      });
    }
    return NextResponse.json({
      asset,
      documents: prepared.map((d) => ({ filename: d.filename, sha256: d.sha256 })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "could not store the asset" },
      { status: 500 },
    );
  }
}
