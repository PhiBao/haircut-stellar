import { NextResponse } from "next/server";
import { z } from "zod";
import { buildPoolTx, POOL_METHODS, type PoolAction } from "@/lib/chain/build-tx";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  address: z.string().min(40).max(60),
  action: z.enum(["deposit", "borrow", "repay", "withdraw"]),
  amount: z.string().regex(/^\d+$/),
  asset: z.string().min(40).max(60).optional(),
});

export async function POST(req: Request) {
  const limit = rateLimit(`build-pool:${clientKey(req)}`, 20, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  try {
    const xdr = await buildPoolTx({
      address: parsed.data.address,
      action: parsed.data.action as PoolAction,
      amount: BigInt(parsed.data.amount),
      asset: parsed.data.asset,
    });
    return NextResponse.json({ xdr, method: POOL_METHODS[parsed.data.action as PoolAction] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "could not build the transaction" },
      { status: 400 },
    );
  }
}
