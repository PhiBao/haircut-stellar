/**
 * One-off: generates the co-resolver keypair, funds it, and converts the resolver
 * account to a 2-of-2 multisig (master weight 2 + co-resolver weight 1, threshold 2).
 * Resolution then requires BOTH keys. Secrets go to web/.env.local only.
 * Run once: cd web && pnpm exec tsx scripts/setup-resolver-multisig.ts
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const ENV_PATH = resolve(process.cwd(), ".env.local");
const server = new Horizon.Server("https://horizon-testnet.stellar.org");

function readEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(ENV_PATH)) return out;
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1]) out[m[1]] = m[2] ?? "";
  }
  return out;
}

function writeEnv(env: Record<string, string>) {
  const lines = Object.keys(env)
    .sort()
    .map((k) => `${k}=${env[k]}`);
  writeFileSync(ENV_PATH, lines.join("\n") + "\n", { mode: 0o600 });
}

async function main() {
  const env = readEnv();
  const resolver = Keypair.fromSecret(env.RESOLVER_SECRET!);

  let co = env.CO_RESOLVER_SECRET ? Keypair.fromSecret(env.CO_RESOLVER_SECRET) : Keypair.random();
  if (!env.CO_RESOLVER_SECRET) {
    env.CO_RESOLVER_PUBLIC = co.publicKey();
    env.CO_RESOLVER_SECRET = co.secret();
    writeEnv(env);
    console.log(`co-resolver created: ${co.publicKey()}`);
  } else {
    console.log(`co-resolver existing: ${co.publicKey()}`);
  }

  const fundRes = await fetch(`https://friendbot.stellar.org/?addr=${co.publicKey()}`);
  console.log(`friendbot co-resolver: ${fundRes.status}`);

  const account = await server.loadAccount(resolver.publicKey());
  const signers = (account as unknown as { signers?: { key: string; weight: number; type: string }[] }).signers ?? [];
  const masterWeight = (account as unknown as { thresholds?: { master_weight?: number } }).thresholds?.master_weight;
  console.log(`resolver signers before: ${JSON.stringify(signers)} master_weight=${masterWeight}`);
  const master = signers.find((s) => s.key === resolver.publicKey());
  const med = (account as unknown as { thresholds?: { med_threshold?: number } }).thresholds?.med_threshold;
  if (signers.some((s) => s.key === co.publicKey()) && master?.weight === 1 && med === 2) {
    console.log("already 2-of-2 (master weight 1 + co-resolver weight 1); nothing to do");
    return;
  }

  const tx = new TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.setOptions({
        signer: { ed25519PublicKey: co.publicKey(), weight: 1 },
        // True 2-of-2: master weight 1 + co-resolver weight 1, threshold 2.
        // (Master weight 2 would let one key resolve alone and makes the second signature "extra".)
        masterWeight: 1,
        lowThreshold: 2,
        medThreshold: 2,
        highThreshold: 2,
      }),
    )
    .setTimeout(60)
    .build();
  tx.sign(resolver);
  // Once the account is already 2-of-2, both keys are required to change it.
  tx.sign(co);
  await server.submitTransaction(tx);
  console.log("resolver converted to 2-of-2");
}

main().catch((err) => {
  console.error("MULTISIG SETUP FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
