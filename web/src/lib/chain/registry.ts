import { Address, nativeToScVal } from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { simulateRead } from "./rpc";

export const STATUS = { ACTIVE: 0, DISPUTED: 1, SLASHED: 2, WITHDRAWN: 3 } as const;
export type StatusName = "active" | "disputed" | "slashed" | "withdrawn";

export type Attestation = {
  id: bigint;
  underwriter: string;
  asset: string;
  payloadHash: string;
  nav: bigint;
  liquidationValue: bigint;
  maxLtvBps: number;
  confidence: number;
  issuedAt: bigint;
  expiresAt: bigint;
  stake: bigint;
  status: number;
};

export type LendingParams = {
  liquidationValue: bigint;
  maxLtvBps: number;
  expiresAt: bigint;
  status: number;
};

type NativeAttestation = {
  id: bigint | number;
  underwriter: string;
  asset: string;
  payload_hash: Uint8Array | string;
  nav: bigint;
  liquidation_value: bigint;
  max_ltv_bps: number;
  confidence: number;
  issued_at: bigint | number;
  expires_at: bigint | number;
  stake: bigint;
  status: number;
};

type NativeParams = {
  liquidation_value: bigint;
  max_ltv_bps: number;
  expires_at: bigint | number;
  status: number;
};

export function toHex(bytes: Uint8Array | string): string {
  if (typeof bytes === "string") return bytes;
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function toAttestation(raw: NativeAttestation): Attestation {
  return {
    id: BigInt(raw.id),
    underwriter: raw.underwriter,
    asset: raw.asset,
    payloadHash: toHex(raw.payload_hash),
    nav: raw.nav,
    liquidationValue: raw.liquidation_value,
    maxLtvBps: raw.max_ltv_bps,
    confidence: raw.confidence,
    issuedAt: BigInt(raw.issued_at),
    expiresAt: BigInt(raw.expires_at),
    stake: raw.stake,
    status: raw.status,
  };
}

export function statusName(status: number): StatusName {
  switch (status) {
    case STATUS.ACTIVE:
      return "active";
    case STATUS.DISPUTED:
      return "disputed";
    case STATUS.SLASHED:
      return "slashed";
    default:
      return "withdrawn";
  }
}

export function isFresh(att: Attestation, nowSeconds: number): boolean {
  return att.status === STATUS.ACTIVE && Number(att.expiresAt) > nowSeconds;
}

export function registryId(): string {
  return getConfig().REGISTRY_CONTRACT_ID;
}

export async function readAttestation(id: bigint): Promise<Attestation | null> {
  const cid = registryId();
  if (!cid) return null;
  try {
    const raw = await simulateRead<NativeAttestation>(cid, "get", [nativeToScVal(id, { type: "u64" })]);
    return toAttestation(raw);
  } catch {
    return null;
  }
}

export async function readLatest(asset: string): Promise<Attestation | null> {
  const id = registryId();
  if (!id || !asset) return null;
  const raw = await simulateRead<NativeAttestation | null>(id, "latest", [new Address(asset).toScVal()]);
  return raw ? toAttestation(raw) : null;
}

export async function readLendingParams(asset: string): Promise<LendingParams | null> {
  const id = registryId();
  if (!id || !asset) return null;
  try {
    const raw = await simulateRead<NativeParams>(id, "get_lending_params", [new Address(asset).toScVal()]);
    return {
      liquidationValue: raw.liquidation_value,
      maxLtvBps: raw.max_ltv_bps,
      expiresAt: BigInt(raw.expires_at),
      status: raw.status,
    };
  } catch {
    return null;
  }
}

export type Reputation = { attestations: number; disputes: number; losses: number; stakeLocked: bigint };

type NativeReputation = { attestations: number; disputes: number; losses: number; stake_locked: bigint };

export async function readReputation(underwriter: string): Promise<Reputation | null> {
  const id = registryId();
  if (!id || !underwriter) return null;
  try {
    const raw = await simulateRead<NativeReputation>(id, "reputation", [
      new Address(underwriter).toScVal(),
    ]);
    return {
      attestations: raw.attestations,
      disputes: raw.disputes,
      losses: raw.losses,
      stakeLocked: raw.stake_locked,
    };
  } catch {
    return null;
  }
}

export async function readConfig(): Promise<{
  admin: string;
  resolver: string;
  treasury: string;
  stakeToken: string;
  minStake: bigint;
  challengeWindow: bigint;
  maxFreshness: bigint;
} | null> {
  const id = registryId();
  if (!id) return null;
  try {
    const raw = await simulateRead<{
      admin: string;
      resolver: string;
      treasury: string;
      stake_token: string;
      min_stake: bigint;
      challenge_window: bigint;
      max_freshness: bigint;
    }>(id, "config", []);
    return {
      admin: raw.admin,
      resolver: raw.resolver,
      treasury: raw.treasury,
      stakeToken: raw.stake_token,
      minStake: raw.min_stake,
      challengeWindow: raw.challenge_window,
      maxFreshness: raw.max_freshness,
    };
  } catch {
    return null;
  }
}

export function attestationIdScVal(id: bigint): ReturnType<typeof nativeToScVal> {
  return nativeToScVal(id, { type: "u64" });
}
