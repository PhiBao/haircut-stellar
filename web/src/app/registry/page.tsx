import Link from "next/link";
import { listAttestationsWithAssets } from "@/lib/db/repo";
import { readAttestation, readReputation } from "@/lib/chain/registry";
import { getConfig } from "@/lib/config";
import { Stamp, type StampStatus } from "@/components/stamp";
import { formatBps, formatDate, formatUsd, formatTusd, shortAddress } from "@/lib/format";

export const dynamic = "force-dynamic";

function stampFor(status: number, expiresAt: bigint): StampStatus {
  if (status === 1) return "disputed";
  if (status === 2) return "slashed";
  if (status === 0 && Number(expiresAt) * 1000 <= Date.now()) return "stale";
  return "active";
}

export default async function RegistryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status: filter } = await searchParams;
  const cfg = getConfig();
  const [rows, reputation] = await Promise.all([
    listAttestationsWithAssets().catch(() => []),
    readReputation(cfg.UNDERWRITER_PUBLIC).catch(() => null),
  ]);

  const enriched = await Promise.all(
    rows.slice(0, 20).map(async (r) => ({
      ...r,
      chain: await readAttestation(BigInt(r.id)).catch(() => null),
    })),
  );

  const filtered = enriched.filter((r) => {
    if (!filter || filter === "all") return true;
    const st = r.chain ? stampFor(r.chain.status, r.chain.expiresAt) : "stale";
    return st === filter;
  });

  return (
    <div className="stack">
      <div>
        <div className="label">Public registry</div>
        <h1 className="display">Attestations</h1>
        <p className="prose">
          Every underwriting judgment, its stake, and its status. Contracts read the same numbers
          from the registry.
        </p>
      </div>

      <div className="sheet" style={{ padding: 24 }}>
        <div className="label" style={{ marginBottom: 12 }}>
          Underwriter reputation
        </div>
        <table className="facts">
          <tbody>
            <tr>
              <th scope="row">Underwriter</th>
              <td className="mono">{shortAddress(cfg.UNDERWRITER_PUBLIC || "not configured")}</td>
            </tr>
            <tr>
              <th scope="row">Attestations</th>
              <td className="mono">{reputation?.attestations ?? "—"}</td>
            </tr>
            <tr>
              <th scope="row">Disputes</th>
              <td className="mono">{reputation?.disputes ?? "—"}</td>
            </tr>
            <tr>
              <th scope="row">Losses</th>
              <td className="mono">{reputation?.losses ?? "—"}</td>
            </tr>
            <tr>
              <th scope="row">Stake locked</th>
              <td className="mono">{reputation ? formatTusd(reputation.stakeLocked) : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="filters label">
        {["all", "active", "disputed", "slashed", "stale"].map((f) => (
          <Link key={f} href={f === "all" ? "/registry" : `/registry?status=${f}`} className="link">
            {f}
          </Link>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="callout" data-tone="neutral">
          No attestations match this filter. Underwrite an asset to create the first one.
        </div>
      ) : (
        <table className="registry">
          <thead>
            <tr>
              <th>Asset</th>
              <th>Liquidation</th>
              <th>Max LTV</th>
              <th>Stake</th>
              <th>Status</th>
              <th>Issued</th>
              <th>Expires</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const st = r.chain ? stampFor(r.chain.status, r.chain.expiresAt) : "stale";
              return (
                <tr key={r.id}>
                  <td>
                    <Link href={`/assets/${r.asset_slug}`} className="link">
                      {r.asset_name}
                    </Link>
                  </td>
                  <td className="mono">{r.chain ? formatUsd(r.chain.liquidationValue) : "—"}</td>
                  <td className="mono">{r.chain ? formatBps(r.chain.maxLtvBps) : "—"}</td>
                  <td className="mono">
                    {r.chain ? formatTusd(r.chain.stake) : formatTusd(BigInt(r.stake_amount))}
                  </td>
                  <td>
                    <Stamp status={st} />
                  </td>
                  <td className="mono">
                    {r.chain ? formatDate(r.chain.issuedAt) : formatDate(r.created_at)}
                  </td>
                  <td className="mono">{r.chain ? formatDate(r.chain.expiresAt) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="mono muted" style={{ fontSize: 11 }}>
        Expired attestations are shown as stale and are refused by lending contracts.
      </p>
    </div>
  );
}
