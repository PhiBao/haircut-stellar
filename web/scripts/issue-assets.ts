/**
 * Issues the demo collateral asset (TBILL, with issuer controls) and a test dollar (tUSDC),
 * creates trustlines, authorises them, mints balances, and deploys both SACs.
 * Secrets come from web/.env.local and are never printed.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import {
  Asset,
  AuthClawbackEnabledFlag,
  AuthRequiredFlag,
  AuthRevocableFlag,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

const ENV_PATH = resolve(process.cwd(), ".env.local");
const HORIZON = "https://horizon-testnet.stellar.org";
const server = new Horizon.Server(HORIZON);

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

async function submitMany(source: Keypair, ops: xdr.Operation[]) {
  const account = await server.loadAccount(source.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  });
  for (const op of ops) builder.addOperation(op);
  const tx = builder.setTimeout(60).build();
  tx.sign(source);
  try {
    return await server.submitTransaction(tx);
  } catch (err) {
    const anyErr = err as { response?: { data?: { extras?: { result_codes?: unknown } } } };
    const codes = anyErr.response?.data?.extras?.result_codes;
    throw new Error(`submit failed: ${JSON.stringify(codes ?? "unknown")}`);
  }
}

function deploySac(assetCode: string, issuerPublic: string, issuerSecret: string): string {
  const out = execFileSync(
    "stellar",
    [
      "contract",
      "asset",
      "deploy",
      "--asset",
      `${assetCode}:${issuerPublic}`,
      "--source-account",
      issuerSecret,
      "--network",
      "testnet",
      "--fee",
      "2000000",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const line = out.trim().split("\n").filter(Boolean).pop() ?? "";
  const match = line.match(/C[A-Z0-9]{55}/);
  if (!match) throw new Error(`could not parse SAC id from: ${line.slice(0, 120)}`);
  return match[0];
}

async function main() {
  const env = readEnv();
  const issuer = Keypair.fromSecret(env.ISSUER_SECRET!);
  const demo = Keypair.fromSecret(env.DEMO_USER_SECRET!);
  const underwriter = Keypair.fromSecret(env.UNDERWRITER_SECRET!);
  const admin = Keypair.fromSecret(env.ADMIN_SECRET!);

  const tbill = new Asset("TBILL", issuer.publicKey());
  // tUSDC is issued by the admin account so it is not subject to the TBILL issuer's AUTH_REQUIRED flag.
  const tusdc = new Asset("tUSDC", admin.publicKey());

  console.log("setting issuer flags on TBILL (auth required, revocable, clawback)");
  await submitMany(issuer, [
    Operation.setOptions({
      setFlags: AuthRequiredFlag | AuthRevocableFlag | AuthClawbackEnabledFlag,
    }),
  ]);

  console.log("creating trustlines");
  await submitMany(demo, [
    Operation.changeTrust({ asset: tbill, limit: "1000000" }),
    Operation.changeTrust({ asset: tusdc, limit: "1000000" }),
  ]);
  await submitMany(underwriter, [Operation.changeTrust({ asset: tusdc, limit: "1000000" })]);

  console.log("authorising the demo user's TBILL trustline");
  await submitMany(issuer, [
    Operation.setTrustLineFlags({
      trustor: demo.publicKey(),
      asset: tbill,
      flags: { authorized: true },
    }),
  ]);

  console.log("minting demo balances");
  await submitMany(issuer, [
    Operation.payment({ destination: demo.publicKey(), asset: tbill, amount: "10000" }),
  ]);
  await submitMany(admin, [
    Operation.payment({ destination: demo.publicKey(), asset: tusdc, amount: "10000" }),
    Operation.payment({ destination: underwriter.publicKey(), asset: tusdc, amount: "1000" }),
  ]);

  console.log("deploying SACs");
  const tbillSac = deploySac("TBILL", issuer.publicKey(), env.ISSUER_SECRET!);
  const tusdcSac = deploySac("tUSDC", admin.publicKey(), env.ADMIN_SECRET!);
  console.log(`TBILL SAC ${tbillSac}`);
  console.log(`tUSDC SAC ${tusdcSac}`);

  env.COLLATERAL_ASSET_CODE = "TBILL";
  env.COLLATERAL_ASSET_ISSUER = issuer.publicKey();
  env.COLLATERAL_SAC_ID = tbillSac;
  env.USDC_SAC_ID = tusdcSac;
  env.USDC_ISSUER = admin.publicKey();
  writeEnv(env);

  const idsPath = resolve(process.cwd(), "src/lib/contracts/ids.ts");
  mkdirSync(resolve(process.cwd(), "src/lib/contracts"), { recursive: true });
  const ids = `// Public deployment identifiers (testnet). Secrets are never stored here.
export const IDS = {
  network: "testnet",
  registry: process.env.REGISTRY_CONTRACT_ID ?? "",
  pool: process.env.POOL_CONTRACT_ID ?? "",
  collateralAssetCode: "TBILL",
  collateralAssetIssuer: "${issuer.publicKey()}",
  collateralSac: "${tbillSac}",
  usdcSac: "${tusdcSac}",
  explorerBase: "https://stellar.expert/explorer/testnet",
} as const;
`;
  writeFileSync(idsPath, ids);

  const doc = `# Testnet deployments

Network: testnet. Generated by \`web/scripts/issue-assets.ts\` and \`scripts/deploy-contracts.sh\`.

| Item | Value |
|---|---|
| Issuer | ${issuer.publicKey()} |
| Collateral asset | TBILL:${issuer.publicKey()} |
| Collateral SAC | ${tbillSac} |
| Test dollar | tUSDC:${admin.publicKey()} |
| tUSDC SAC | ${tusdcSac} |
| Registry | (see below) |
| Pool | (see below) |

Explorer: https://stellar.expert/explorer/testnet/contract/${tbillSac}
`;
  mkdirSync(resolve(process.cwd(), "..", "docs"), { recursive: true });
  writeFileSync(resolve(process.cwd(), "..", "docs", "deployments.md"), doc);
  console.log("wrote ids.ts and docs/deployments.md");
}

main().catch((err) => {
  console.error("ISSUE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
