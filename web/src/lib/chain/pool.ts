import { Address } from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { simulateRead } from "./rpc";

export type PoolPosition = {
  asset: string;
  collateral: bigint;
  debt: bigint;
  maxBorrow: bigint;
};

type NativePosition = {
  asset: string;
  collateral: bigint;
  debt: bigint;
  max_borrow: bigint;
};

export function poolId(): string {
  return getConfig().POOL_CONTRACT_ID;
}

export function toPosition(raw: NativePosition): PoolPosition {
  return {
    asset: raw.asset,
    collateral: raw.collateral,
    debt: raw.debt,
    maxBorrow: raw.max_borrow,
  };
}

export async function readPosition(user: string): Promise<PoolPosition | null> {
  const id = poolId();
  if (!id || !user) return null;
  try {
    const raw = await simulateRead<NativePosition>(id, "position", [new Address(user).toScVal()]);
    return toPosition(raw);
  } catch {
    return null;
  }
}

export async function readPoolConfig(): Promise<{ admin: string; usdc: string; registry: string } | null> {
  const id = poolId();
  if (!id) return null;
  try {
    const raw = await simulateRead<{ admin: string; usdc: string; registry: string }>(id, "config", []);
    return raw;
  } catch {
    return null;
  }
}
