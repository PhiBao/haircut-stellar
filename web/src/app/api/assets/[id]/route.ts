import { NextResponse } from "next/server";
import { getAssetById, latestRun, listDocuments } from "@/lib/db/repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const asset = await getAssetById(id);
    if (!asset) return NextResponse.json({ error: "not found" }, { status: 404 });
    const [run, docs] = await Promise.all([latestRun(asset.id), listDocuments(asset.id)]);
    return NextResponse.json({
      asset,
      documents: docs,
      run: run
        ? { id: run.id, status: run.status, payload: run.payload, payloadHash: run.payload_hash, model: run.model }
        : null,
    });
  } catch {
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}
