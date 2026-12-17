import { NextResponse } from "next/server";
import { readPosition } from "@/lib/chain/pool";
import { assetBalance } from "@/lib/chain/balances";
import { getConfig } from "@/lib/config";
import { assertValidAddress } from "@/lib/chain/build-tx";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address") ?? "";
  try {
    assertValidAddress(address);
  } catch {
    return NextResponse.json({ error: "invalid address" }, { status: 400 });
  }
  const cfg = getConfig();
  const [position, tbill, tusdc] = await Promise.all([
    readPosition(address).catch(() => null),
    assetBalance(address, "TBILL", cfg.COLLATERAL_ASSET_ISSUER).catch(() => 0n),
    assetBalance(address, "tUSDC", cfg.ADMIN_PUBLIC).catch(() => 0n),
  ]);
  return NextResponse.json({
    address,
    position: position
      ? {
          collateral: position.collateral.toString(),
          debt: position.debt.toString(),
          maxBorrow: position.maxBorrow.toString(),
        }
      : null,
    tbill: tbill.toString(),
    tusdc: tusdc.toString(),
  });
}
