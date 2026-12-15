import { NextResponse } from "next/server";
import { poolAction, type PoolAction } from "@/lib/chain/pool-write";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;

const ACTIONS: PoolAction[] = ["deposit", "borrow", "repay", "withdraw"];

export async function POST(req: Request) {
  const limit = rateLimit(`pool:${clientKey(req)}`, 30, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "too many transactions", retryAfter: limit.retryAfter }, { status: 429 });
  }

  let body: { action?: string; amount?: string; asset?: string } = {};
  try {
    body = (await req.json()) as { action?: string; amount?: string; asset?: string };
  } catch {
    body = {};
  }
  if (!body.action || !ACTIONS.includes(body.action as PoolAction)) {
    return NextResponse.json({ error: "invalid action" }, { status: 400 });
  }
  const amount = BigInt(body.amount ?? "0");
  if (amount <= 0n) return NextResponse.json({ error: "invalid amount" }, { status: 400 });

  try {
    const res = await poolAction({
      action: body.action as PoolAction,
      amount,
      asset: body.asset,
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "pool action failed" },
      { status: 502 },
    );
  }
}
