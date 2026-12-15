import Link from "next/link";

export function Rationale({ text, payloadHash }: { text: string; payloadHash: string }) {
  return (
    <div>
      <h2 className="h3">Why this number</h2>
      <p className="rationale">{text}</p>
      <p className="footnote">
        Payload hash{" "}
        <Link className="link mono" href={`/verify/${payloadHash}`}>
          {payloadHash}
        </Link>
      </p>
    </div>
  );
}
