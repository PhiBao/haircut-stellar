/**
 * Smoke test for the chain client against the deployed testnet contracts.
 * Run: cd web && pnpm exec tsx scripts/smoke-chain.ts
 */
import { readLatest, readLendingParams } from "../src/lib/chain/registry";
import { readPosition } from "../src/lib/chain/pool";
import { getAssetFacts } from "../src/lib/chain/asset-facts";

async function main() {
  process.loadEnvFile(new URL("../.env.local", import.meta.url).pathname);
  const asset = process.env.COLLATERAL_SAC_ID!;
  const user = process.env.DEMO_USER_PUBLIC!;

  const latest = await readLatest(asset);
  console.log("latest:", latest ? { id: latest.id, nav: latest.nav, liq: latest.liquidationValue, ltv: latest.maxLtvBps, status: latest.status } : null);

  const params = await readLendingParams(asset);
  console.log("lending params:", params);

  const pos = await readPosition(user);
  console.log("position:", pos);

  const facts = await getAssetFacts({
    name: "Treasury Bill Fund",
    assetCode: process.env.COLLATERAL_ASSET_CODE!,
    issuer: process.env.COLLATERAL_ASSET_ISSUER!,
    sacAddress: asset,
  });
  console.log("facts:", facts);
}

main().catch((err) => {
  console.error("SMOKE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
