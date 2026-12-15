import { describe, expect, it } from "vitest";
import { isFresh, statusName, toAttestation } from "./registry";
import { toPosition } from "./pool";
import { toAssetFacts } from "./asset-facts";

describe("attestation conversion", () => {
  const raw = {
    id: 7n,
    underwriter: "GU",
    asset: "CA",
    payload_hash: new Uint8Array([0xab, 0xcd]),
    nav: 10_000_000n,
    liquidation_value: 8_200_000n,
    max_ltv_bps: 5500,
    confidence: 1,
    issued_at: 100n,
    expires_at: 200n,
    stake: 500_000_000n,
    status: 0,
  };

  it("maps snake_case and bytes", () => {
    const att = toAttestation(raw);
    expect(att.id).toBe(7n);
    expect(att.payloadHash).toBe("abcd");
    expect(att.liquidationValue).toBe(8_200_000n);
    expect(att.maxLtvBps).toBe(5500);
  });

  it("names statuses", () => {
    expect(statusName(0)).toBe("active");
    expect(statusName(1)).toBe("disputed");
    expect(statusName(2)).toBe("slashed");
    expect(statusName(3)).toBe("withdrawn");
  });

  it("treats expired or non-active attestations as not fresh", () => {
    const att = toAttestation(raw);
    expect(isFresh(att, 150)).toBe(true);
    expect(isFresh(att, 200)).toBe(false);
    expect(isFresh({ ...att, status: 1 }, 150)).toBe(false);
  });
});

describe("pool conversion", () => {
  it("maps position fields", () => {
    const pos = toPosition({
      asset: "CA",
      collateral: 10_000_000_000n,
      debt: 4_000_000_000n,
      max_borrow: 4_510_000_000n,
    });
    expect(pos.maxBorrow).toBe(4_510_000_000n);
  });
});

describe("asset facts", () => {
  it("maps issuer flags and nulls", () => {
    const facts = toAssetFacts(
      { name: "TBILL", assetCode: "TBILL", issuer: "GI", sacAddress: "CS" },
      { flags: { auth_required: false, auth_revocable: true, auth_clawback_enabled: true } },
      12,
      0,
    );
    expect(facts.authRequired).toBe(false);
    expect(facts.revocable).toBe(true);
    expect(facts.clawbackEnabled).toBe(true);
    expect(facts.authorizedHolders).toBe(12);
  });

  it("returns null flags when the asset is unknown", () => {
    const facts = toAssetFacts(
      { name: "X", assetCode: "X", issuer: "GI", sacAddress: "CS" },
      null,
      null,
      null,
    );
    expect(facts.authRequired).toBeNull();
    expect(facts.transferVolume30dUsd).toBeNull();
  });
});
