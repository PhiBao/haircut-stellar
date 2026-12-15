import { getHorizon } from "./rpc";

export async function assetBalance(
  publicKey: string,
  code: string,
  issuer: string,
): Promise<bigint> {
  try {
    const account = await getHorizon().loadAccount(publicKey);
    const balance = account.balances.find(
      (b) => "asset_code" in b && b.asset_code === code && b.asset_issuer === issuer,
    );
    if (!balance) return 0n;
    return BigInt(Math.round(Number(balance.balance) * 1_000_0000));
  } catch {
    return 0n;
  }
}

export async function nativeBalance(publicKey: string): Promise<string> {
  try {
    const account = await getHorizon().loadAccount(publicKey);
    const native = account.balances.find((b) => b.asset_type === "native");
    return native?.balance ?? "0";
  } catch {
    return "0";
  }
}
