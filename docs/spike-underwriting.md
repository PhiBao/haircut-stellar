# Underwriting spike — T04

Documents are **synthetic excerpts modelled on public disclosures** for three real Stellar/real-world asset profiles (BENJI-like, deJAAA-like, eurSAFO-like). The point is to test whether the engine produces defensible, conservative numbers — not to reproduce the actual funds.

Model: `openai/gpt-5.4-mini`

| Asset | Reference | Liquidation | Haircut | Max LTV | Confidence |
|---|---|---|---|---|---|
| BENJI-like | $1.0000 | $0.8800 | 12.0% | 38.0% | medium |
| deJAAA-like | $1.0000 | $0.8200 | 18.0% | 65.0% | medium |
| eurSAFO-like | $1.0000 | $0.8800 | 12.0% | 50.0% | medium |

## BENJI-like

> Tokenized US Treasury money-market fund, US persons only, issuer freeze/clawback.

```json
{
  "reference_value": 1,
  "liquidation_value": 0.88,
  "haircut_bps": 1200,
  "max_ltv_bps": 3800,
  "confidence": "medium",
  "risk_factors": [
    {
      "code": "ISSUER_CONTROL",
      "severity": "high",
      "note": "On-chain controls allow the issuer to freeze balances and claw back tokens, and the transfer agent can also refuse transfers or redeem holders for eligibility reasons."
    },
    {
      "code": "TRANSFER_RESTRICTION",
      "severity": "high",
      "note": "Transfers are limited to the fund or approved eligible transferees, so a lender may not be able to move collateral to a liquidator without issuer approval."
    },
    {
      "code": "MARKET_DEPTH",
      "severity": "high",
      "note": "On-chain activity shows no 30-day transfer volume and only one authorized holder, indicating no observable secondary market depth."
    },
    {
      "code": "HOLDER_CONCENTRATION",
      "severity": "high",
      "note": "Only one authorized holder is shown on-chain, increasing execution risk and reducing confidence in realizable value."
    }
  ],
  "rationale": "The fund is a stable-value money market vehicle with daily NAV and same-day ordinary redemptions, so the base reference is $1.00 per unit. However, for secured lending the realizable value is materially lower because the token is permissioned, issuer-controlled, and effectively illiquid on-chain. The documents and chain facts show approval-gated transfers, revocation and clawback rights, and no recent transfer volume with a single authorized holder. In a forced sale to an approved buyer within 90 days, a conservative recovery is about 88 cents on the dollar. That implies a 1,200 bps haircut and a conservative advance rate of 3,800 bps, which is well below the 50% threshold given the transfer and control constraints.",
  "red_flags": [
    "Collateral transfer depends on issuer approval and the issuer can freeze or claw back tokens, which may prevent a liquidator from taking control promptly."
  ]
}
```

## deJAAA-like

> Tokenized AAA CLO wrapper, freely transferable, monthly redemption, wrapper/bridge risk.

```json
{
  "reference_value": 1,
  "liquidation_value": 0.82,
  "haircut_bps": 1800,
  "max_ltv_bps": 6500,
  "confidence": "medium",
  "risk_factors": [
    {
      "code": "REDEMPTION_WINDOW",
      "severity": "high",
      "note": "Redemptions are only available monthly and can take up to 30 days to settle, so a 90-day forced sale depends on timing and may miss one or more windows."
    },
    {
      "code": "TRANSFER_RESTRICTION",
      "severity": "medium",
      "note": "The token is transferable, but the documents indicate support is intended through approved venues rather than a broad open market."
    },
    {
      "code": "MARKET_DEPTH",
      "severity": "high",
      "note": "There is no established secondary market, so a lender would likely need to rely on issuer-supported transfer or redemption rather than immediate market sale."
    },
    {
      "code": "WRAPPER_BRIDGE",
      "severity": "medium",
      "note": "The asset is a wrapper/SPV token rather than a direct claim on the fund, and the documents note wrapper and bridge-related operational risks."
    },
    {
      "code": "CREDIT_QUALITY",
      "severity": "low",
      "note": "Underlying exposure is to AAA-rated CLO collateral, but the fund value can still move with market spreads and default expectations."
    }
  ],
  "rationale": "The documents support a reference value of 1.00 per token as the NAV-based unit value. For forced-sale purposes, I apply a conservative discount because the asset is not a direct fund interest, has monthly redemption only, settles with delay, and lacks an established secondary market. The on-chain facts show transfer is not permissioned and there is no clawback or revocation, which helps, but the holder base is still modest and liquidity is limited. I estimate a 18% haircut, implying a 0.82 liquidation value within 90 days. Given the redemption gate, settlement lag, and market-depth uncertainty, a prudent secured lender should advance no more than 65% of reference value.",
  "red_flags": []
}
```

## eurSAFO-like

> EUR overnight swap fund, EU investors, daily liquidity, issuer controls, low on-chain float.

```json
{
  "reference_value": 1,
  "liquidation_value": 0.88,
  "haircut_bps": 1200,
  "max_ltv_bps": 5000,
  "confidence": "medium",
  "risk_factors": [
    {
      "code": "TRANSFER_RESTRICTION",
      "severity": "high",
      "note": "Transfers need management-company approval and eligibility checks, so a buyer pool is limited and sale execution depends on issuer consent."
    },
    {
      "code": "REDEMPTION_WINDOW",
      "severity": "medium",
      "note": "Although the fund targets daily liquidity, same-day settlement is subject to a liquidity gate and redemptions can be suspended in stress."
    },
    {
      "code": "HOLDER_CONCENTRATION",
      "severity": "medium",
      "note": "Only 12 authorized holders are shown on-chain, indicating a small and potentially thinly traded holder base."
    },
    {
      "code": "MARKET_DEPTH",
      "severity": "high",
      "note": "No 30-day transfer volume is recorded on-chain, so there is no evidence of secondary market depth for a forced sale."
    },
    {
      "code": "ISSUER_CONTROL",
      "severity": "high",
      "note": "The token is revocable and clawback-enabled, and the issuer can freeze or recover tokens, which weakens collateral certainty."
    }
  ],
  "rationale": "The fund’s stated reference value is EUR 1.00 per unit, treated as USD 1.00 for this excerpt because no FX rate is provided. For a 90-day forced sale, I apply a conservative 12% discount due to issuer-approved transfers, eligibility gating, liquidity gates, possible suspension of redemptions, very limited holder base, and no observed transfer volume. The on-chain controls materially reduce collateral certainty, so the lender should underwrite at 50% LTV. This is consistent with a permissioned asset with weak observable market depth and issuer control.",
  "red_flags": [
    "Issuer can freeze or recover tokens, so a liquidator may not have unconditional control over the collateral."
  ]
}
```

## Judgement

**Pass.** The engine produced conservative, differentiated and explainable numbers, and the ordering is correct: the freely transferable wrapper (deJAAA-like) earns a 65% advance rate, the permissioned funds with issuer freeze/clawback (BENJI-like, eurSAFO-like) are held to 38% and 50%.

What is credible:
- Every rationale names the specific mechanism behind the number (approval-gated transfers, freeze/clawback, monthly redemption with a 10% gate, holder concentration, no observed volume).
- Risk factors are specific and correctly coded, not generic.
- Haircuts sit inside the calibration prior (500–2500 bps for restricted/illiquid, plus wrapper risk).
- The model distinguishes a wrapper with no direct fund claim from a direct fund interest.

What is weak and must be disclosed:
- The documents are synthetic excerpts, not the funds' actual filings; the numbers are illustrative.
- LTV is still model-chosen (bounded by deterministic clamps). It is responsive, but it is a judgment, not a formula.
- Confidence is `medium` everywhere because the excerpts are thin; real filings should lift this.
- A 12% haircut on a T-bill fund is severe. It is defensible given one authorised holder and zero transfer volume, but it shows the model is sensitive to on-chain concentration — which is the intent.

Decision: proceed with the full product; no narrowing to receivables is needed. The remaining validation is external: show a report to a lending team and record the reaction (T30 / `VALIDATION.md`).
