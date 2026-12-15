/**
 * Provisions testnet accounts and writes secrets to web/.env.local (gitignored).
 * Prints public keys only. Never prints secrets.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";

const ENV_PATH = resolve(process.cwd(), ".env.local");
const FRIENDBOT = "https://friendbot.stellar.org";

function readEnv(): Record<string, string> {
  if (!existsSync(ENV_PATH)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && m[1]) out[m[1]] = m[2] ?? "";
  }
  return out;
}

async function fund(publicKey: string): Promise<void> {
  const res = await fetch(`${FRIENDBOT}/?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) {
    const body = await res.text();
    if (!body.includes("already funded") && !body.includes("createAccountAlreadyExist")) {
      throw new Error(`friendbot ${res.status}: ${body.slice(0, 200)}`);
    }
  }
}

async function main() {
  const env = readEnv();
  const roles = ["ADMIN", "UNDERWRITER", "RESOLVER", "TREASURY", "ISSUER", "DEMO_USER"] as const;

  for (const role of roles) {
    const pubKey = `${role}_PUBLIC`;
    const secKey = `${role}_SECRET`;
    if (env[pubKey] && env[secKey]) {
      console.log(`${role}: existing ${env[pubKey]}`);
      continue;
    }
    const kp = Keypair.random();
    env[pubKey] = kp.publicKey();
    env[secKey] = kp.secret();
    console.log(`${role}: created ${kp.publicKey()}`);
  }

  if (!env.ADMIN_TOKEN) {
    env.ADMIN_TOKEN = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("hex");
    console.log("ADMIN_TOKEN: generated");
  }
  if (!env.DOC_ENCRYPTION_KEY) {
    env.DOC_ENCRYPTION_KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
    console.log("DOC_ENCRYPTION_KEY: generated");
  }

  for (const role of ["ADMIN", "UNDERWRITER", "RESOLVER", "TREASURY", "ISSUER", "DEMO_USER"] as const) {
    const pk = env[`${role}_PUBLIC`]!;
    await fund(pk);
    console.log(`${role}: funded`);
  }

  const lines = Object.keys(env)
    .sort()
    .map((k) => `${k}=${env[k]}`);
  writeFileSync(ENV_PATH, lines.join("\n") + "\n", { mode: 0o600 });
  console.log(`wrote ${ENV_PATH}`);
}

main().catch((err) => {
  console.error("PROVISION FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
