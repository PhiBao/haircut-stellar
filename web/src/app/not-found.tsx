import Link from "next/link";

export default function NotFound() {
  return (
    <div className="stack" style={{ maxWidth: 680 }}>
      <div className="label">404</div>
      <h1 className="display">Nothing at this address</h1>
      <p className="prose">
        The asset, attestation or proof page does not exist. It may have been created on a different
        testnet deployment.
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link className="btn btn--primary" href="/">
          Assets
        </Link>
        <Link className="btn btn--ghost" href="/registry">
          Registry
        </Link>
      </div>
    </div>
  );
}
