import { Asset } from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { getHorizon } from "./rpc";

export type AssetFacts = {
  name: string;
  assetCode: string;
  issuer: string;
  authRequired: boolean | null;
  revocable: boolean | null;
  clawbackEnabled: boolean | null;
  authorizedHolders: number | null;
  transferVolume30dUsd: number | null;
  sacAddress: string;
};

type HorizonAssetRecord = {
  flags?: {
    auth_required?: boolean;
    auth_revocable?: boolean;
    auth_clawback_enabled?: boolean;
  };
  num_accounts?: number;
};

export function toAssetFacts(
  base: { name: string; assetCode: string; issuer: string; sacAddress: string },
  record: HorizonAssetRecord | null,
  authorizedHolders: number | null,
  transferVolume30dUsd: number | null,
): AssetFacts {
  return {
    ...base,
    authRequired: record?.flags?.auth_required ?? null,
    revocable: record?.flags?.auth_revocable ?? null,
    clawbackEnabled: record?.flags?.auth_clawback_enabled ?? null,
    authorizedHolders,
    transferVolume30dUsd,
    sacAddress: base.sacAddress,
  } as AssetFacts;
}

export async function getAssetFacts(input: {
  name: string;
  assetCode: string;
  issuer: string;
  sacAddress: string;
}): Promise<AssetFacts> {
  const cfg = getConfig();
  const server = getHorizon();
  let record: HorizonAssetRecord | null = null;
  let authorizedHolders: number | null = null;
  let volume: number | null = null;

  try {
    const res = await server.assets().forCode(input.assetCode).forIssuer(input.issuer).call();
    record = (res.records[0] as HorizonAssetRecord | undefined) ?? null;
  } catch {
    record = null;
  }

  try {
    const asset = new Asset(input.assetCode, input.issuer);
    const accounts = await server.accounts().forAsset(asset).limit(200).call();
    let count = 0;
    for (const account of accounts.records) {
      const balance = account.balances.find(
        (b) =>
          "asset_code" in b &&
          b.asset_code === input.assetCode &&
          "asset_issuer" in b &&
          b.asset_issuer === input.issuer,
      );
      if (balance && (!("is_authorized" in balance) || balance.is_authorized !== false)) count++;
    }
    authorizedHolders = count;
  } catch {
    authorizedHolders = null;
  }

  try {
    const cutoff = Date.now() - 30 * 86_400_000;
    const payments = await server.payments().forAccount(input.issuer).order("desc").limit(200).call();
    let sum = 0;
    for (const p of payments.records) {
      if (p.type !== "payment") continue;
      const rec = p as { asset_code?: string; asset_issuer?: string; amount?: string; created_at?: string };
      if (rec.asset_code !== input.assetCode || rec.asset_issuer !== input.issuer) continue;
      const at = rec.created_at ? Date.parse(rec.created_at) : 0;
      if (at < cutoff) continue;
      sum += Number(rec.amount ?? 0);
    }
    volume = sum;
  } catch {
    volume = null;
  }

  return toAssetFacts(input, record, authorizedHolders, volume);
}
