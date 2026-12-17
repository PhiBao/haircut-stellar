import { notFound } from "next/navigation";
import { getAssetBySlug, getAttestation, latestAttestationForAsset, latestRun, listDocuments } from "@/lib/db/repo";
import { readAttestation, readLatest, STATUS } from "@/lib/chain/registry";
import type { ReportPayload } from "@/lib/underwriting/run";
import { MemoHeader } from "@/components/memo-header";
import { HaircutFigure } from "@/components/haircut-figure";
import { FactsTable, type Fact } from "@/components/facts-table";
import { RiskList } from "@/components/risk-list";
import { Rationale } from "@/components/rationale";
import { LinkButton } from "@/components/button";
import { Stamp, type StampStatus } from "@/components/stamp";
import { formatBps, formatDate, formatUsd, formatTusd, shortAddress } from "@/lib/format";
import { IDS } from "@/lib/contracts/ids";

export const dynamic = "force-dynamic";

function stampFor(status: number, expiresAt: bigint): StampStatus {
  if (status === STATUS.DISPUTED) return "disputed";
  if (status === STATUS.SLASHED) return "slashed";
  if (status === STATUS.ACTIVE && Number(expiresAt) * 1000 <= Date.now()) return "stale";
  return "active";
}

const CONFIDENCE: Record<number, string> = { 0: "LOW", 1: "MEDIUM", 2: "HIGH" };

export default async function AssetPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const asset = await getAssetBySlug(slug).catch(() => null);
  if (!asset) notFound();

  const dbAtt = await latestAttestationForAsset(asset.id).catch(() => null);
  const byId = dbAtt ? await readAttestation(BigInt(dbAtt.id)).catch(() => null) : null;
  const [att, run, docs] = await Promise.all([
    Promise.resolve(byId ?? readLatest(asset.sac_address).catch(() => null)),
    latestRun(asset.id).catch(() => null),
    listDocuments(asset.id).catch(() => []),
  ]);

  if (!run) {
    return (
      <div className="stack">
        <h1 className="display">{asset.name}</h1>
        <div className="callout" data-tone="neutral">
          No underwriting run yet. Submit documents and run the engine from the underwrite page.
        </div>
        <LinkButton href="/underwrite" variant="primary">
          Underwrite an asset
        </LinkButton>
      </div>
    );
  }

  const payload = run.payload as ReportPayload;
  const report = payload.output;

  if (!att) {
    return (
      <div className="stack">
        <h1 className="display">{asset.name}</h1>
        <p className="prose">
          Underwriting is drafted but not yet attested on-chain. The memo publishes when the
          underwriter stakes money on it.
        </p>
        <div className="callout" data-tone="neutral">
          Draft — {formatBps(report.haircut_bps)} haircut, {formatBps(report.max_ltv_bps)} max LTV.
        </div>
      </div>
    );
  }

  const status = stampFor(att.status, att.expiresAt);
  const row = await getAttestation(Number(att.id)).catch(() => null);
  const facts = payload.facts;
  const explorer = (path: string) => `${IDS.explorerBase}/${path}`;

  const railFacts: Fact[] = [
    { label: "Asset", value: `${facts.assetCode}:${shortAddress(facts.issuer)}` },
    { label: "SAC", value: shortAddress(asset.sac_address), mono: true },
    { label: "Issuer freeze", value: facts.revocable === null ? "unknown" : facts.revocable ? "YES" : "no" },
    { label: "Clawback", value: facts.clawbackEnabled === null ? "unknown" : facts.clawbackEnabled ? "YES" : "no" },
    { label: "Transfer approval", value: facts.authRequired === null ? "unknown" : facts.authRequired ? "required" : "not required" },
    {
      label: "Authorised holders",
      value: facts.authorizedHolders === null ? "unknown" : facts.authorizedHolders.toString(),
      mono: true,
    },
    {
      label: "30-day volume",
      value:
        facts.transferVolume30dUsd === null
          ? "unknown"
          : `$${facts.transferVolume30dUsd.toLocaleString("en-US")}`,
      mono: true,
    },
    { label: "Attestation", value: `#${att.id.toString()}`, mono: true },
    { label: "Stake · tUSDC", value: formatTusd(att.stake), mono: true },
    { label: "Issued", value: formatDate(att.issuedAt) },
    { label: "Expires", value: formatDate(att.expiresAt) },
    { label: "Model", value: payload.model, mono: true },
  ];

  return (
    <article className="report">
      <aside className="rail">
        <FactsTable facts={railFacts} />
        <hr className="rule" style={{ margin: "24px 0" }} />
        <div className="label">Attestation transaction</div>
        {row ? (
          <a className="hash link" href={explorer(`tx/${row.tx_hash}`)} target="_blank" rel="noreferrer noopener">
            {row.tx_hash.slice(0, 18)}…
          </a>
        ) : (
          <span className="hash">not indexed</span>
        )}
        <div className="label" style={{ marginTop: 16 }}>
          Collateral contract
        </div>
        <a
          className="hash link"
          href={explorer(`contract/${asset.sac_address}`)}
          target="_blank"
          rel="noreferrer noopener"
        >
          {asset.sac_address.slice(0, 18)}…
        </a>
        <div style={{ display: "flex", gap: 10, marginTop: 24, flexWrap: "wrap" }}>
          <LinkButton href="/borrow" variant="primary">
            Borrow against it
          </LinkButton>
          <LinkButton href={`/disputes/${att.id.toString()}`} variant="ghost">
            Challenge
          </LinkButton>
        </div>
      </aside>

      <div className="memo">
        <MemoHeader
          name={asset.name}
          issuer={asset.issuer_name ?? asset.asset_issuer}
          attestationId={att.id}
          issuedAt={att.issuedAt}
          status={status}
          stake={att.stake}
        />
        <hr className="double-rule" style={{ margin: "24px 0" }} />
        <div className="report-grid">
          <HaircutFigure
            liquidationValue={att.liquidationValue}
            nav={att.nav}
            haircutBps={report.haircut_bps}
          />
          <FactsTable
            facts={[
              { label: "Max LTV", value: formatBps(report.max_ltv_bps), mono: true },
              { label: "Confidence", value: CONFIDENCE[att.confidence] ?? "—" },
              { label: "Status", value: <Stamp status={status} /> },
            ]}
          />
        </div>
        {status === "stale" ? (
          <div className="callout" style={{ marginTop: 24 }}>
            This attestation has expired. Lending contracts fail closed until a fresh one is published.
          </div>
        ) : null}
        {status === "slashed" ? (
          <div className="callout" style={{ marginTop: 24 }}>
            This attestation was slashed after a successful challenge. Do not use it.
          </div>
        ) : null}
        <hr className="rule" style={{ margin: "28px 0" }} />
        <Rationale text={report.rationale} payloadHash={run.payload_hash} />
        <hr className="rule" style={{ margin: "28px 0" }} />
        <div>
          <h2 className="h3">Risk factors</h2>
          <RiskList factors={report.risk_factors} />
          {report.red_flags.length > 0 ? (
            <div className="callout" style={{ marginTop: 16 }}>
              <strong>Red flags.</strong> {report.red_flags.join(" · ")}
            </div>
          ) : null}
        </div>
        <hr className="rule" style={{ margin: "28px 0" }} />
        <div>
          <h2 className="h3">Documents</h2>
          <p className="body muted" style={{ marginTop: 4 }}>
            Source documents are confidential and never published. Only their hashes are on record.
          </p>
          <table className="facts">
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <th scope="row">{d.filename}</th>
                  <td className="mono">{d.sha256.slice(0, 24)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}
