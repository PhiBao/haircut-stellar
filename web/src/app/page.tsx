import Link from "next/link";
import { listAttestationsWithAssets } from "@/lib/db/repo";
import { readAttestation } from "@/lib/chain/registry";
import { LinkButton } from "@/components/button";
import { Sheet } from "@/components/sheet";
import { Stamp, type StampStatus } from "@/components/stamp";
import { formatBps, formatUsd, formatTusd } from "@/lib/format";

export const dynamic = "force-dynamic";

function stampFor(status: number, expiresAt: bigint): StampStatus {
  if (status === 1) return "disputed";
  if (status === 2) return "slashed";
  if (status === 0 && Number(expiresAt) * 1000 <= Date.now()) return "stale";
  return "active";
}

export default async function Page() {
  const attestations = await listAttestationsWithAssets().catch(() => []);
  let first = attestations[0] ?? null;
  let chain = first ? await readAttestation(BigInt(first.id)).catch(() => null) : null;
  for (const candidate of attestations.slice(0, 6)) {
    const c = await readAttestation(BigInt(candidate.id)).catch(() => null);
    if (c && c.status === 0 && Number(c.expiresAt) * 1000 > Date.now()) {
      first = candidate;
      chain = c;
      break;
    }
  }
  const status = chain ? stampFor(chain.status, chain.expiresAt) : null;

  return (
    <div className="stack" style={{ gap: 40 }}>
      <section className="stack" style={{ marginTop: 24 }}>
        <div className="label">Stellar testnet · risk oracle</div>
        <h1 className="display measure">What is it worth if you have to sell it?</h1>
        <p className="prose">
          Haircut underwrites tokenized assets that have no market. It publishes a
          liquidation-adjusted value and a max LTV, stakes its own money on the number, and lets
          anyone challenge it.
        </p>
      </section>

      {first && chain && status ? (
        <Sheet>
          <div className="label">Live attestation</div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 24,
              flexWrap: "wrap",
              marginTop: 12,
            }}
          >
            <div>
              <h2 className="h2">
                <Link className="link" href={`/assets/${first.asset_slug}`}>
                  {first.asset_name}
                </Link>
              </h2>
              <div className="mono muted" style={{ fontSize: 13, marginTop: 4 }}>
                attestation #{chain.id.toString()} · stake {formatTusd(chain.stake)} · expires{" "}
                {new Date(Number(chain.expiresAt) * 1000).toISOString().slice(0, 10)}
              </div>
            </div>
            <Stamp status={status} animate />
          </div>
          <hr className="double-rule" style={{ margin: "20px 0" }} />
          <div className="report-grid">
            <div>
              <div className="label">Liquidation value</div>
              <p className="figure">{formatUsd(chain.liquidationValue)}</p>
              <div className="figure-sub">
                of {formatUsd(chain.nav)} NAV · {formatBps(10000 - Number((chain.liquidationValue * 10000n) / chain.nav))} haircut
              </div>
            </div>
            <table className="facts">
              <tbody>
                <tr>
                  <th scope="row">Max LTV</th>
                  <td className="mono">{formatBps(chain.maxLtvBps)}</td>
                </tr>
                <tr>
                  <th scope="row">Status</th>
                  <td>{status.toUpperCase()}</td>
                </tr>
                <tr>
                  <th scope="row">Challengeable</th>
                  <td>yes, with a bond</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
            <LinkButton href={`/assets/${first.asset_slug}`} variant="primary">
              Read the memo
            </LinkButton>
            <LinkButton href={`/disputes/${chain.id.toString()}`} variant="ghost">
              Challenge it
            </LinkButton>
          </div>
        </Sheet>
      ) : (
        <Sheet>
          <div className="label">No attestation yet</div>
          <p className="body measure" style={{ marginTop: 12 }}>
            The registry has no attestations on this deployment. Underwrite an asset to publish the
            first one.
          </p>
          <div style={{ marginTop: 20 }}>
            <LinkButton href="/underwrite" variant="primary">
              Underwrite an asset
            </LinkButton>
          </div>
        </Sheet>
      )}

      <section>
        <hr className="rule" />
        <div className="how">
          {[
            {
              n: "01",
              title: "Read the terms",
              body: "The engine reads offering documents and the issuer controls on-chain: freeze, clawback, approval-gated transfers, holder concentration, transfer volume.",
            },
            {
              n: "02",
              title: "Stake a number",
              body: "It publishes a liquidation-adjusted value and a max LTV, and stakes tUSDC (a self-issued test dollar) on the judgment. Lending contracts read the same number.",
            },
            {
              n: "03",
              title: "Let anyone challenge",
              body: "Anyone can dispute with a bond. A resolver settles; the wrong side is slashed, and the underwriter's public accuracy record updates.",
            },
          ].map((s) => (
            <div key={s.n} className="how-row">
              <div className="label">{s.n}</div>
              <div>
                <h3 className="h3">{s.title}</h3>
                <p className="body measure" style={{ marginTop: 6, color: "var(--color-ink-2)" }}>
                  {s.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="stack">
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <LinkButton href="/underwrite" variant="primary">
            Underwrite an asset
          </LinkButton>
          <LinkButton href="/registry" variant="ghost">
            Registry
          </LinkButton>
          <LinkButton href="/borrow" variant="ghost">
            Borrow against an attestation
          </LinkButton>
        </div>
      </section>
    </div>
  );
}
