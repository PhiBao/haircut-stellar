/**
 * Seeds the demo state. Idempotent. Uses real on-chain attestations and labelled fixture memos
 * so a fresh database renders the full judge path without spending LLM tokens.
 *
 * Run: cd web && pnpm exec tsx scripts/seed-demo.ts
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  addDocument,
  createAsset,
  createDispute,
  createRun,
  getAssetById,
  getAttestationSafe,
  getDispute,
  listAssets,
  listDocuments,
  latestRun,
  resolveDispute,
  upsertAttestation,
} from "../src/lib/db/repo";
import { seal } from "../src/lib/crypto/encrypt";
import { canonicalHash, sha256Hex } from "../src/lib/crypto/hash";
import { readLatest } from "../src/lib/chain/registry";
import { getAssetFacts } from "../src/lib/chain/asset-facts";
import type { ReportPayload } from "../src/lib/underwriting/run";
import type { RawReport } from "../src/lib/llm/schema";

const SAMPLE = readFileSync(resolve(process.cwd(), "src/fixtures/sample.pdf"));

const TX = {
  attest2: "53f8c1fe37e52f6ad9dc8963f0f08307254cd188996ad7e02e818b9c234f5c03",
  dispute1: "fdf0fb2617cb5881e713f47ef124fc562d1175243702182983a2e6f812e7cc53",
  resolve1: "3356db36dcf316538c1715e3dbb38f333759f7c1295f430bb42cf0f5d7e81c7e",
  attest3: "490c072170d6bbfc76bfb9724cf28ce009efb68be31f0fc745a3ddbb42215f93",
  dispute2: "782b9786580a4872daf8e9988ea3425351d79bedd2829a5071dbd0190905486a",
  resolve2: "cd7cde00ed628497ab692447e19438e8928a0f7af3f85611c076f25fcb45fea8",
} as const;

function tbillReport(): RawReport {
  return {
    reference_value: 1,
    liquidation_value: 0.92,
    haircut_bps: 800,
    max_ltv_bps: 5000,
    confidence: "medium",
    risk_factors: [
      {
        code: "TRANSFER_RESTRICTION",
        severity: "high",
        note: "Transfers require the issuer to approve the receiving address, which limits the pool of approved buyers in a forced sale.",
      },
      {
        code: "ISSUER_CONTROL",
        severity: "high",
        note: "The issuer can freeze balances and recover tokens, so a liquidator may not keep unconditional control of the collateral.",
      },
      {
        code: "MARKET_DEPTH",
        severity: "medium",
        note: "Observed on-chain transfer volume is minimal, indicating thin secondary activity and a likely execution discount.",
      },
    ],
    rationale:
      "The fund is a stable-value money market vehicle with daily NAV and same-day ordinary redemptions, so the reference value is $1.00 per unit. For secured lending the realisable value is lower because the token is permissioned, the issuer can freeze or recover balances, and on-chain transfer volume is negligible. A conservative 8% haircut and a 50% advance rate leave room for a forced exit through issuer-approved buyers.",
    red_flags: [
      "Issuer can freeze or recover tokens, so a liquidator may not have unconditional control of the collateral.",
    ],
  };
}

function slashedReport(): RawReport {
  return {
    reference_value: 1,
    liquidation_value: 0.95,
    haircut_bps: 500,
    max_ltv_bps: 8000,
    confidence: "high",
    risk_factors: [
      {
        code: "CREDIT_QUALITY",
        severity: "low",
        note: "The reference asset is a short-dated treasury exposure with high credit quality.",
      },
      {
        code: "MARKET_DEPTH",
        severity: "low",
        note: "Daily redemption and a broad holder base support near-term liquidity.",
      },
    ],
    rationale:
      "Short-dated treasury exposure with daily liquidity and a broad holder base. A small 5% haircut covers settlement and operational risk, supporting an 80% advance rate. This memo is a seeded fixture used to demonstrate the slashing path; it is not a live underwriting run.",
    red_flags: [],
  };
}

async function payloadFor(
  asset: { name: string; asset_code: string | null; asset_issuer: string | null; sac_address: string },
  report: RawReport,
): Promise<{ payload: ReportPayload; hash: string }> {
  const facts = await getAssetFacts({
    name: asset.name,
    assetCode: asset.asset_code ?? "TBILL",
    issuer: asset.asset_issuer ?? "",
    sacAddress: asset.sac_address,
  }).catch(() => ({
    name: asset.name,
    assetCode: asset.asset_code ?? "TBILL",
    issuer: asset.asset_issuer ?? "",
    authRequired: null,
    revocable: null,
    clawbackEnabled: null,
    authorizedHolders: null,
    transferVolume30dUsd: null,
    sacAddress: asset.sac_address,
  }));

  const payload: ReportPayload = {
    version: 1,
    asset: {
      name: asset.name,
      assetCode: asset.asset_code ?? "TBILL",
      issuer: asset.asset_issuer ?? "",
      sacAddress: asset.sac_address,
    },
    facts,
    documents: [{ filename: "sample.pdf", sha256: sha256Hex(SAMPLE) }],
    output: report,
    model: "fixture (seed)",
    created_at: new Date().toISOString(),
  };
  return { payload, hash: canonicalHash(payload) };
}

async function ensureAsset(input: {
  name: string;
  issuerName: string;
  code: string;
  issuer: string;
  sac: string;
}) {
  const assets = await listAssets();
  const existing = assets.find((a) => a.sac_address === input.sac);
  const asset =
    existing ??
    (await createAsset({
      name: input.name,
      issuerName: input.issuerName,
      assetCode: input.code,
      assetIssuer: input.issuer,
      sacAddress: input.sac,
    }));
  if (!existing) console.log(`asset created: ${asset.slug}`);
  const docs = await listDocuments(asset.id);
  if (docs.length === 0) {
    const sealed = seal(SAMPLE);
    await addDocument({
      assetId: asset.id,
      filename: "sample.pdf",
      mime: "application/pdf",
      sha256: sha256Hex(SAMPLE),
      ciphertext: sealed.ciphertext,
      iv: sealed.iv,
      tag: sealed.tag,
    });
  }
  return asset;
}

async function ensureRun(assetId: string, report: RawReport) {
  const asset = await getAssetById(assetId);
  if (!asset) throw new Error("asset missing");
  const existing = await latestRun(assetId);
  if (existing) {
    console.log(`run exists for ${asset.slug}: ${existing.id}`);
    return existing;
  }
  const { payload, hash } = await payloadFor(asset, report);
  const run = await createRun({ assetId, payload, payloadHash: hash, model: "fixture (seed)" });
  console.log(`run created for ${asset.slug}: ${run.id}`);
  return run;
}

async function main() {
  process.loadEnvFile(new URL("../.env.local", import.meta.url).pathname);
  const cfg = process.env;

  const tbill = await ensureAsset({
    name: "Treasury Bill Fund",
    issuerName: "Haircut Demo Issuer",
    code: cfg.COLLATERAL_ASSET_CODE!,
    issuer: cfg.COLLATERAL_ASSET_ISSUER!,
    sac: cfg.COLLATERAL_SAC_ID!,
  });
  const tbillChain = await readLatest(tbill.sac_address);
  if (!tbillChain) throw new Error("no on-chain attestation for the collateral asset");
  const tbillRun = await ensureRun(tbill.id, tbillReport());
  if (!(await getAttestationSafe(Number(tbillChain.id)))) {
    await upsertAttestation({
      id: Number(tbillChain.id),
      assetId: tbill.id,
      runId: tbillRun.id,
      underwriter: cfg.UNDERWRITER_PUBLIC!,
      stakeAmount: tbillChain.stake.toString(),
      txHash: TX.attest2,
      ledger: null,
      expiresAt: new Date(Number(tbillChain.expiresAt) * 1000),
      status: "active",
    });
    console.log(`attestation seeded: #${tbillChain.id}`);
  }
  if (!(await getDispute(1))) {
    await createDispute({
      id: 1,
      attestationId: Number(tbillChain.id),
      disputer: cfg.DEMO_USER_PUBLIC!,
      bond: "1000000000",
      evidenceHash: sha256Hex("seed evidence 1"),
      evidenceText:
        "The haircut ignores the daily redemption window in section 4 of the terms; a forced sale within 90 days could clear at NAV less a modest discount. The challenge was rejected and the attestation stands.",
      txHash: TX.dispute1,
    });
    await resolveDispute(1, TX.resolve1, "rejected");
    console.log("rejected challenge seeded");
  }

  const slashed = await ensureAsset({
    name: "AAA CLO Wrapper (slashed demo)",
    issuerName: "Haircut Demo Issuer",
    code: "tUSDC",
    issuer: cfg.ADMIN_PUBLIC!,
    sac: cfg.USDC_SAC_ID!,
  });
  const slashedChain = await readLatest(slashed.sac_address);
  if (slashedChain) {
    const run = await ensureRun(slashed.id, slashedReport());
    if (!(await getAttestationSafe(Number(slashedChain.id)))) {
      await upsertAttestation({
        id: Number(slashedChain.id),
        assetId: slashed.id,
        runId: run.id,
        underwriter: cfg.UNDERWRITER_PUBLIC!,
        stakeAmount: slashedChain.stake.toString(),
        txHash: TX.attest3,
        ledger: null,
        expiresAt: new Date(Number(slashedChain.expiresAt) * 1000),
        status: "slashed",
      });
      console.log(`slashed attestation seeded: #${slashedChain.id}`);
    }
    if (!(await getDispute(2))) {
      await createDispute({
        id: 2,
        attestationId: Number(slashedChain.id),
        disputer: cfg.DEMO_USER_PUBLIC!,
        bond: "1000000000",
        evidenceHash: sha256Hex("seed evidence 2"),
        evidenceText:
          "The memo overstates recovery: the wrapper has no direct claim on the underlying fund and the redemption gate can delay exit beyond 90 days. The challenge was upheld and the stake was slashed.",
        txHash: TX.dispute2,
      });
      await resolveDispute(2, TX.resolve2, "upheld");
      console.log("upheld challenge seeded");
    }
  }

  console.log("seed complete");
}

main().catch((err) => {
  console.error("SEED FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
