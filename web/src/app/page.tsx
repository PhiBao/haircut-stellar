import { LinkButton } from "@/components/button";
import { Sheet } from "@/components/sheet";

export default function Page() {
  return (
    <div className="stack">
      <div className="stack" style={{ marginTop: 32 }}>
        <div className="label">STELLAR TESTNET · RISK ORACLE</div>
        <h1 className="display measure">What is it worth if you have to sell it?</h1>
        <p className="prose">
          Haircut underwrites tokenized assets that have no market. It publishes a liquidation-adjusted
          value and a max LTV, stakes its own money on the number, and lets anyone challenge it.
        </p>
      </div>

      <Sheet>
        <div className="label">BUILD IN PROGRESS</div>
        <p className="body measure" style={{ marginTop: 12 }}>
          The underwriting engine, the attestation registry and the demo lending pool are being built
          now. The finished app will show a live memo here.
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 20, flexWrap: "wrap" }}>
          <LinkButton href="/underwrite" variant="primary">
            Underwrite an asset
          </LinkButton>
          <LinkButton href="/registry" variant="ghost">
            View registry
          </LinkButton>
        </div>
      </Sheet>
    </div>
  );
}
