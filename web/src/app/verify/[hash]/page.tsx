import Link from "next/link";
import { notFound } from "next/navigation";
import { findRunByPayloadHash, getAttestation, listDocuments } from "@/lib/db/repo";
import { readLatest } from "@/lib/chain/registry";
import { getConfig } from "@/lib/config";
import type { ReportPayload } from "@/lib/underwriting/run";
import { Stamp, type StampStatus } from "@/components/stamp";
import { formatBps, formatDate, formatUsd, shortAddress } from "@/lib/format";
import { IDS } from "@/lib/contracts/ids";
import { RecomputePanel } from "@/components/recompute-panel";
import { canonicalHash } from "@/lib/crypto/hash";

export const dynamic = "force-dynamic";

function stampFor(status: number, expiresAt: bigint): StampStatus {
  if (status === 1) return "disputed";
  if (status === 2) return "slashed";
  if (status === 0 && Number(expiresAt) * 1000 <= Date.now()) return "stale";
  return "active";
}

export default async function VerifyPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const run = await findRunByPayloadHash(hash).catch(() => null);
  if (!run) notFound();

  const cfg = getConfig();
  const payload = run.payload as ReportPayload;
  const [att, docs] = await Promise.all([
    readLatest(run.sac_address).catch(() => null),
    listDocuments(run.asset_id).catch(() => []),
  ]);
  const row = att ? await getAttestation(Number(att.id)).catch(() => null) : null;
  const status = att ? stampFor(att.status, att.expiresAt) : "stale";
  const explorer = (path: string) => `${IDS.explorerBase}/${path}`;

  return (
    <article className="stack verify" style={{ maxWidth: 860 }}>
      <header>
        <div className="label">Attestation verification</div>
        <h1 className="display">Proof page</h1>
        <p className="prose">
          This page is derived from public chain data. The source documents are not published; their
          SHA-256 hashes are listed below.
        </p>
      </header>

      <div className="sheet" style={{ padding: 28 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <div className="label">Asset</div>
            <h2 className="h2" style={{ marginTop: 6 }}>
              <Link className="link" href={`/assets/${run.asset_slug}`}>
                {run.asset_name}
              </Link>
            </h2>
          </div>
          <Stamp status={status} />
        </div>

        <hr className="rule" style={{ margin: "20px 0" }} />

        <table className="facts">
          <tbody>
            <tr>
              <th scope="row">Liquidation value</th>
              <td className="mono">{att ? formatUsd(att.liquidationValue) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Reference NAV</th>
              <td className="mono">{att ? formatUsd(att.nav) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Haircut</th>
              <td className="mono">{formatBps(payload.output.haircut_bps)}</td>
            </tr>
            <tr>
              <th scope="row">Max LTV</th>
              <td className="mono">{formatBps(payload.output.max_ltv_bps)}</td>
            </tr>
            <tr>
              <th scope="row">Confidence</th>
              <td>{payload.output.confidence.toUpperCase()}</td>
            </tr>
            <tr>
              <th scope="row">Payload hash</th>
              <td className="mono" style={{ wordBreak: "break-all" }}>{run.payload_hash}</td>
            </tr>
            <tr>
              <th scope="row">Attestation</th>
              <td className="mono">{att ? `#${att.id.toString()}` : "not attested"}</td>
            </tr>
            <tr>
              <th scope="row">Stake</th>
              <td className="mono">{att ? formatUsd(att.stake) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Underwriter</th>
              <td className="mono">{shortAddress(cfg.UNDERWRITER_PUBLIC)}</td>
            </tr>
            <tr>
              <th scope="row">Issued</th>
              <td className="mono">{att ? formatDate(att.issuedAt) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Expires</th>
              <td className="mono">{att ? formatDate(att.expiresAt) : "—"}</td>
            </tr>
            <tr>
              <th scope="row">Model</th>
              <td className="mono">{payload.model}</td>
            </tr>
            <tr>
              <th scope="row">Registry</th>
              <td className="mono">
                <a className="link" href={explorer(`contract/${cfg.REGISTRY_CONTRACT_ID}`)} target="_blank" rel="noreferrer noopener">
                  {shortAddress(cfg.REGISTRY_CONTRACT_ID)}
                </a>
              </td>
            </tr>
            <tr>
              <th scope="row">Transaction</th>
              <td className="mono">
                {row ? (
                  <a className="link" href={explorer(`tx/${row.tx_hash}`)} target="_blank" rel="noreferrer noopener">
                    {row.tx_hash.slice(0, 24)}…
                  </a>
                ) : (
                  "not indexed"
                )}
              </td>
            </tr>
          </tbody>
        </table>

        <hr className="rule" style={{ margin: "20px 0" }} />

        <div className="label">Source documents (hashes only)</div>
        <table className="facts" style={{ marginTop: 8 }}>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <th scope="row">{d.filename}</th>
                <td className="mono" style={{ wordBreak: "break-all" }}>{d.sha256}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sheet" style={{ padding: 28 }}>
        <RecomputePanel payload={payload} expectedHash={run.payload_hash} />
        <p className="footnote" style={{ marginTop: 16 }}>
          server check: {canonicalHash(payload) === run.payload_hash ? "canonical hash matches the stored payload hash" : "MISMATCH — server payload does not hash to the stored value"}
        </p>
      </div>

      <p className="mono muted no-print" style={{ fontSize: 11 }}>
        Anyone can recompute the payload hash from the published report fields and document hashes.
      </p>
    </article>
  );
}
