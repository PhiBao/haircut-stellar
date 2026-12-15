/**
 * T04 spike: can the engine produce a defensible liquidation haircut?
 * Runs three underwriting jobs against NEAR AI and writes docs/spike-underwriting.md.
 * Documents are synthetic excerpts modelled on public disclosures; this is stated in the output.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { SYSTEM_PROMPT, buildUserPrompt, type AssetFactsForPrompt } from "../src/lib/llm/prompt";
import { parseReportJson, type RawReport } from "../src/lib/llm/schema";
import { applyClamps } from "../src/lib/underwriting/clamp";

function loadEnv() {
  if (process.env.NEAR_AI_API_KEY && process.env.LLM_API_KEY) return;
  try {
    const raw = readFileSync(resolve(process.cwd(), "..", ".env"), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && m[1] && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {
    // no root .env; rely on shell
  }
}

type Case = {
  facts: AssetFactsForPrompt;
  documents: string[];
  note: string;
};

const CASES: Record<string, Case> = {
  "BENJI-like": {
    note: "Tokenized US Treasury money-market fund, US persons only, issuer freeze/clawback.",
    facts: {
      name: "Franklin OnChain U.S. Government Money Fund (synthetic excerpt)",
      assetCode: "BENJI",
      issuer: "GBENJIISSUER0000000000000000000000000000000000000000",
      authRequired: true,
      revocable: true,
      clawbackEnabled: true,
      authorizedHolders: 1,
      transferVolume30dUsd: 0,
      sacAddress: "CBENJISAC000000000000000000000000000000000000000000",
    },
    documents: [
      `PROSPECTUS EXCERPT — FUND SUMMARY
The Fund is a money market fund that seeks to provide current income while maintaining liquidity and a stable share price of $1.00. The Fund invests at least 99.5% of its total assets in cash, U.S. Government securities, and/or repurchase agreements collateralised by U.S. Government securities.
Shares are offered only to U.S. persons who complete identity verification. Shares are not registered under the Securities Act and may not be transferred except to the Fund or to an eligible transferee approved by the Fund.
The Fund computes its net asset value daily at 4:00 p.m. Eastern Time. Redemptions are ordinarily settled on the same business day when instructions are received before the cut-off.
The Fund's transfer agent may freeze an account, refuse a transfer, or redeem shares if it believes the holder is not eligible. The Fund may require an investor to provide information to comply with anti-money-laundering and sanctions rules.
The token is issued on a public blockchain. The issuer retains the ability to freeze token balances and to claw back tokens in limited circumstances, including legal or regulatory requirements.`,
      `FEES AND RISKS
An expense ratio of 0.20% is deducted from the Fund's assets. The Fund is not insured by the FDIC. Although the Fund seeks to preserve a $1.00 share price, there is no guarantee it will do so. Interest rate changes may affect the Fund's yield.`,
    ],
  },
  "deJAAA-like": {
    note: "Tokenized AAA CLO wrapper, freely transferable, monthly redemption, wrapper/bridge risk.",
    facts: {
      name: "deJAAA — AAA CLO fund exposure (synthetic excerpt)",
      assetCode: "deJAAA",
      issuer: "GDEJAAAISSUER000000000000000000000000000000000000000",
      authRequired: false,
      revocable: false,
      clawbackEnabled: false,
      authorizedHolders: 41,
      transferVolume30dUsd: 2_450_000,
      sacAddress: "CDEJAASAC000000000000000000000000000000000000000000",
    },
    documents: [
      `OFFERING MEMORANDUM EXCERPT
deJAAA is a freely transferable token representing exposure to a fund that invests primarily in AAA-rated collateralised loan obligations. The token is issued by a special-purpose vehicle and is not a direct interest in the underlying fund.
Net asset value is calculated monthly based on valuations provided by the fund administrator, with a lag of up to ten business days. Redemption requests are accepted monthly and settled within thirty days, subject to available liquidity and a redemption gate of 10% of outstanding tokens per month.
The token is transferable without issuer approval. There is no established secondary market, but the issuer intends to support transfers through approved venues. The token wrapper, the smart contract, and any bridge used to move the token between networks carry risks that are separate from the credit risk of the underlying CLOs.
The underlying portfolio has a weighted average rating of AAA and a weighted average life of 4.2 years.`,
      `RISK FACTORS
The value of the underlying CLOs may fall if default rates rise. The wrapper may be upgraded, paused, or migrated, which could delay redemption. Token holders have no direct claim against the underlying fund.`,
    ],
  },
  "eurSAFO-like": {
    note: "EUR overnight swap fund, EU investors, daily liquidity, issuer controls, low on-chain float.",
    facts: {
      name: "eurSAFO overnight swap fund (synthetic excerpt)",
      assetCode: "eurSAFO",
      issuer: "GEURSAFOISSUER00000000000000000000000000000000000000",
      authRequired: true,
      revocable: true,
      clawbackEnabled: true,
      authorizedHolders: 12,
      transferVolume30dUsd: 0,
      sacAddress: "CEURSAFSAC00000000000000000000000000000000000000000",
    },
    documents: [
      `FUND RULES EXCERPT
The Fund is a French money market fund investing in euro-denominated overnight swaps and deposits. It seeks a stable net asset value of EUR 1.00 and daily liquidity.
Units are reserved for professional and eligible counterparties established in the European Economic Area that have completed onboarding. Transfers require the approval of the management company and are subject to eligibility checks.
Redemption requests received before 11:00 CET are settled the same business day, subject to a liquidity gate. In stressed conditions the Fund may suspend redemptions temporarily.
The token is issued on Stellar. The issuer may freeze a holder's tokens or recover tokens where required by law or where a holder becomes ineligible.`,
      `RISKS
The Fund's yield depends on short-term euro interest rates. Counterparty risk on swap providers is mitigated by collateral arrangements. The Fund is not a deposit and is not covered by a deposit guarantee scheme.`,
    ],
  },
};

async function callLlm(facts: AssetFactsForPrompt, documents: string[]): Promise<RawReport> {
  const base = process.env.LLM_BASE_URL || "https://cloud-api.near.ai/v1";
  const key = process.env.LLM_API_KEY || process.env.NEAR_AI_API_KEY || "";
  const model = process.env.LLM_MODEL || "openai/gpt-5.4-mini";
  if (!key) throw new Error("missing LLM key");

  const body = {
    model,
    temperature: 0.2,
    max_tokens: 2000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(facts, documents) },
    ],
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
      const data = JSON.parse(text) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("empty completion");
      const raw = parseReportJson(content);
      const textLength = documents.join("\n").length;
      return applyClamps(raw, { documentCount: documents.length, textLength });
    } catch (err) {
      if (attempt === 2) throw err;
      await new Promise((r) => setTimeout(r, 1200));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("unreachable");
}

async function main() {
  loadEnv();
  const lines: string[] = [];
  lines.push("# Underwriting spike — T04\n");
  lines.push(
    "Documents are **synthetic excerpts modelled on public disclosures** for three real Stellar/real-world asset profiles (BENJI-like, deJAAA-like, eurSAFO-like). The point is to test whether the engine produces defensible, conservative numbers — not to reproduce the actual funds.\n",
  );
  lines.push(`Model: \`${process.env.LLM_MODEL || "openai/gpt-5.4-mini"}\`\n`);

  const results: { name: string; report: RawReport; ms: number }[] = [];

  for (const [name, c] of Object.entries(CASES)) {
    const t0 = Date.now();
    process.stdout.write(`underwriting ${name} … `);
    const report = await callLlm(c.facts, c.documents);
    const ms = Date.now() - t0;
    results.push({ name, report, ms });
    console.log(
      `haircut ${(report.haircut_bps / 100).toFixed(1)}% ltv ${(report.max_ltv_bps / 100).toFixed(1)}% conf ${report.confidence} (${ms}ms)`,
    );
  }

  lines.push("| Asset | Reference | Liquidation | Haircut | Max LTV | Confidence |");
  lines.push("|---|---|---|---|---|---|");
  for (const r of results) {
    lines.push(
      `| ${r.name} | $${r.report.reference_value.toFixed(4)} | $${r.report.liquidation_value.toFixed(4)} | ${(r.report.haircut_bps / 100).toFixed(1)}% | ${(r.report.max_ltv_bps / 100).toFixed(1)}% | ${r.report.confidence} |`,
    );
  }
  lines.push("");

  for (const r of results) {
    lines.push(`## ${r.name}\n`);
    lines.push(`> ${CASES[r.name]!.note}\n`);
    lines.push("```json");
    lines.push(JSON.stringify(r.report, null, 2));
    lines.push("```\n");
  }

  lines.push("## Judgement\n");
  lines.push("_Filled in by the builder after reviewing the outputs._\n");

  mkdirSync(resolve(process.cwd(), "..", "docs"), { recursive: true });
  writeFileSync(resolve(process.cwd(), "..", "docs", "spike-underwriting.md"), lines.join("\n"));
  console.log("wrote docs/spike-underwriting.md");
}

main().catch((err) => {
  console.error("SPIKE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
