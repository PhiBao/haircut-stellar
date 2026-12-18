/**
 * Ensures core accounts hold a trustline to Circle testnet USDC.
 * Idempotent. Secrets from web/.env.local, never printed.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const ENV_PATH = resolve(process.cwd(), ".env.local");
const server = new Horizon.Server("https://horizon-testnet.stellar.org");
export const CIRCLE_USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

function readEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(ENV_PATH)) return out;
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1]) out[m[1]] = m[2] ?? "";
  }
  return out;
}

async function ensure(kp: Keypair, asset: Asset, label: string) {
  const account = await server.loadAccount(kp.publicKey());
  const has = account.balances.some(
    (b) => "asset_code" in b && b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer(),
  );
  if (has) {
    console.log(`${label}: trustline present`);
    return;
  }
  const tx = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset, limit: "1000000000" }))
    .setTimeout(60)
    .build();
  tx.sign(kp);
  await server.submitTransaction(tx);
  console.log(`${label}: trustline created`);
}

async function main() {
  const env = readEnv();
  const asset = new Asset("USDC", CIRCLE_USDC_ISSUER);
  const roles: Array<[string, string]> = [
    ["ADMIN", "admin"],
    ["UNDERWRITER", "underwriter"],
    ["DEMO_USER", "demo user"],
    ["TREASURY", "treasury"],
    ["RESOLVER", "resolver"],
  ];
  for (const [role, label] of roles) {
    await ensure(Keypair.fromSecret(env[`${role}_SECRET`]!), asset, label);
  }
}

main().catch((err) => {
  console.error("TRUSTLINE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
