import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/admin";
import { attestRun } from "@/lib/underwriting/attest";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const unauthorized = requireAdmin(req);
  if (unauthorized) return unauthorized;

  const { id } = await params;
  let body: { runId?: string } = {};
  try {
    body = (await req.json()) as { runId?: string };
  } catch {
    body = {};
  }

  try {
    const result = await attestRun(id, body.runId, { allowAdmin: true });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "attestation failed" },
      { status: 502 },
    );
  }
}
