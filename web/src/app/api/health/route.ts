import { NextResponse } from "next/server";
import { getConfig, isDemoMode } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getConfig();
  return NextResponse.json({
    ok: true,
    network: config.STELLAR_NETWORK,
    demoMode: isDemoMode(),
    registry: config.REGISTRY_CONTRACT_ID ? "configured" : "missing",
    pool: config.POOL_CONTRACT_ID ? "configured" : "missing",
    time: new Date().toISOString(),
  });
}
