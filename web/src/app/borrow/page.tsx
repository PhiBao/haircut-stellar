import { listAssets, listAttestationsWithAssets } from "@/lib/db/repo";
import { readLatest } from "@/lib/chain/registry";
import { readPosition } from "@/lib/chain/pool";
import { assetBalance } from "@/lib/chain/balances";
import { getConfig } from "@/lib/config";
import { BorrowForm } from "@/components/borrow-form";
import { LinkButton } from "@/components/button";

export const dynamic = "force-dynamic";

export default async function BorrowPage() {
  const cfg = getConfig();
  const assets = await listAssets().catch(() => []);
  const attestations = await listAttestationsWithAssets().catch(() => []);

  let asset = assets.find((a) => a.sac_address === cfg.COLLATERAL_SAC_ID) ?? null;
  if (!asset && attestations[0]) {
    asset = assets.find((a) => a.id === attestations[0]!.asset_id) ?? null;
  }

  if (!asset) {
    return (
      <div className="stack">
        <h1 className="display">Borrow against an attested asset</h1>
        <div className="callout" data-tone="neutral">
          No attested asset exists yet. Underwrite and publish an asset first.
        </div>
        <LinkButton href="/underwrite" variant="primary">
          Underwrite an asset
        </LinkButton>
      </div>
    );
  }

  const [chain, position, walletCollateral, walletUsdc] = await Promise.all([
    readLatest(asset.sac_address).catch(() => null),
    readPosition(cfg.DEMO_USER_PUBLIC).catch(() => null),
    assetBalance(cfg.DEMO_USER_PUBLIC, "TBILL", cfg.COLLATERAL_ASSET_ISSUER).catch(() => 0n),
    assetBalance(cfg.DEMO_USER_PUBLIC, "tUSDC", cfg.ADMIN_PUBLIC).catch(() => 0n),
  ]);

  const active = chain && chain.status === 0 && Number(chain.expiresAt) * 1000 > Date.now();

  return (
    <div className="stack">
      <div>
        <div className="label">Demo lending pool</div>
        <h1 className="display">Borrow against an attested asset</h1>
        <p className="prose">
          The pool reads the registry, sizes the loan against the liquidation value and max LTV, and
          refuses anything stale, disputed or slashed.
        </p>
      </div>

      {!active ? (
        <div className="callout">
          This asset has no fresh, active attestation. The pool will refuse a borrow until a fresh
          memo is published.
        </div>
      ) : null}

      <BorrowForm
        assetName={asset.name}
        assetSac={asset.sac_address}
        collateral={position?.collateral ?? 0n}
        debt={position?.debt ?? 0n}
        maxBorrow={position?.maxBorrow ?? 0n}
        walletCollateral={walletCollateral}
        walletUsdc={walletUsdc}
        demoUser={cfg.DEMO_USER_PUBLIC}
      />
    </div>
  );
}
