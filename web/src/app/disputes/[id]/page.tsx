import Link from "next/link";
import { notFound } from "next/navigation";
import { getAssetById, getAttestation, getDisputeByAttestation } from "@/lib/db/repo";
import { readAttestation, readLatest } from "@/lib/chain/registry";
import { ChallengeForm } from "@/components/challenge-form";
import { ResolvePanel } from "@/components/resolve-panel";
import { Stamp, type StampStatus } from "@/components/stamp";
import { formatBps, formatDate, formatTusd, formatUsd, shortAddress } from "@/lib/format";
import { IDS } from "@/lib/contracts/ids";

export const dynamic = "force-dynamic";

function stampFor(status: number, expiresAt: bigint): StampStatus {
  if (status === 1) return "disputed";
  if (status === 2) return "slashed";
  if (status === 0 && Number(expiresAt) * 1000 <= Date.now()) return "stale";
  return "active";
}

export default async function DisputePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const attestationId = Number(id);
  if (!Number.isFinite(attestationId)) notFound();

  const row = await getAttestation(attestationId).catch(() => null);
  if (!row) notFound();
  const asset = await getAssetById(row.asset_id).catch(() => null);
  if (!asset) notFound();

  const [chain, dispute] = await Promise.all([
    readAttestation(BigInt(attestationId)).catch(() => null),
    getDisputeByAttestation(attestationId).catch(() => null),
  ]);

  const effectiveChain = chain ?? (await readLatest(asset.sac_address).catch(() => null));
  const status = effectiveChain ? stampFor(effectiveChain.status, effectiveChain.expiresAt) : "stale";
  const explorer = (path: string) => `${IDS.explorerBase}/${path}`;

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div>
        <div className="label">Challenge · attestation #{attestationId}</div>
        <h1 className="display">{asset.name}</h1>
        <div style={{ marginTop: 12 }}>
          <Stamp status={status} />
        </div>
      </div>

      <div className="sheet" style={{ padding: 24 }}>
        <table className="facts">
          <tbody>
            <tr>
              <th scope="row">Liquidation value</th>
              <td className="mono">{effectiveChain ? formatUsd(effectiveChain.liquidationValue) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Max LTV</th>
              <td className="mono">{effectiveChain ? formatBps(effectiveChain.maxLtvBps) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Stake at issue</th>
              <td className="mono">{formatTusd(BigInt(row.stake_amount))}</td>
            </tr>
            <tr>
              <th scope="row">Stake now</th>
              <td className="mono">{effectiveChain ? formatTusd(effectiveChain.stake) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Expires</th>
              <td className="mono">{effectiveChain ? formatDate(effectiveChain.expiresAt) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Report</th>
              <td>
                <Link className="link" href={`/assets/${asset.slug}`}>
                  read the memo
                </Link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {dispute ? (
        <div className="stack">
          <div className="sheet" style={{ padding: 24 }}>
            <div className="label">Challenge record</div>
            <table className="facts" style={{ marginTop: 12 }}>
              <tbody>
                <tr>
                  <th scope="row">Challenger</th>
                  <td className="mono">{shortAddress(dispute.disputer)}</td>
                </tr>
                <tr>
                  <th scope="row">Bond</th>
                  <td className="mono">{formatTusd(BigInt(dispute.bond))}</td>
                </tr>
                <tr>
                  <th scope="row">Status</th>
                  <td>{dispute.status}</td>
                </tr>
                <tr>
                  <th scope="row">Transaction</th>
                  <td>
                    <a
                      className="hash link"
                      href={explorer(`tx/${dispute.tx_hash}`)}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      {dispute.tx_hash.slice(0, 22)}…
                    </a>
                  </td>
                </tr>
              </tbody>
            </table>
            <hr className="rule" style={{ margin: "20px 0" }} />
            <div className="label">Evidence</div>
            <p className="body measure" style={{ marginTop: 8 }}>
              {dispute.evidence_text}
            </p>
            <p className="footnote">evidence hash {dispute.evidence_hash}</p>
          </div>

          {dispute.status === "open" ? (
            <div className="sheet" style={{ padding: 24 }}>
              <ResolvePanel attestationId={attestationId} />
            </div>
          ) : (
            <div className="callout">
              {dispute.status === "upheld" ? (
                <>
                  Challenge upheld. The underwriter&apos;s stake was slashed:{" "}
                  {formatTusd(BigInt(row.stake_amount) / 2n)} to the challenger,{" "}
                  {formatTusd(BigInt(row.stake_amount) - BigInt(row.stake_amount) / 2n)} to the
                  treasury, and the {formatTusd(BigInt(dispute.bond))} bond returned to the
                  challenger. The attestation is unusable.
                </>
              ) : (
                <>
                  Challenge rejected. The attestation stands. The challenger&apos;s{" "}
                  {formatTusd(BigInt(dispute.bond))} bond was split:{" "}
                  {formatTusd(BigInt(dispute.bond) / 2n)} to the underwriter,{" "}
                  {formatTusd(BigInt(dispute.bond) - BigInt(dispute.bond) / 2n)} to the treasury.
                </>
              )}
              {dispute.resolved_tx ? (
                <>
                  {" "}
                  <a
                    className="link"
                    href={explorer(`tx/${dispute.resolved_tx}`)}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    resolution transaction
                  </a>
                </>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <div className="sheet" style={{ padding: 24 }}>
          <ChallengeForm attestationId={attestationId} />
        </div>
      )}
    </div>
  );
}
