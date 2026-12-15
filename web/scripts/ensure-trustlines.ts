/**
 * Ensures the treasury and resolver accounts can hold tUSDC (needed for bond/stake splits).
 * Idempotent. Secrets are read from web/.env.local and never printed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const ENV_PATH = resolve(process.cwd(), ".env.local");
const server = new Horizon.Server("https://horizon-testnet.stellar.org");

function readEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1]) out[m[1]] = m[2] ?? "";
  }
  return out;
}

async function ensure(kp: Keypair, asset: Asset) {
  const account = await server.loadAccount(kp.publicKey());
  const has = account.balances.some(
    (b) => "asset_code" in b && b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer(),
  );
  if (has) {
    console.log(`${kp.publicKey()}: trustline present`);
    return;
  }
  const tx = new TransactionBuilder(account, { fee: "1000000", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset, limit: "1000000000" }))
    .setTimeout(60)
    .build();
  tx.sign(kp);
  await server.submitTransaction(tx);
  console.log(`${kp.publicKey()}: trustline created`);
}

async function main() {
  const env = readEnv();
  const asset = new Asset("tUSDC", env.ADMIN_PUBLIC!);
  for (const role of ["TREASURY", "RESOLVER"]) {
    await ensure(Keypair.fromSecret(env[`${role}_SECRET`]!), asset);
  }
}

main().catch((err) => {
  console.error("TRUSTLINE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
