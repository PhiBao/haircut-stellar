export function Rationale({ text, payloadHash }: { text: string; payloadHash: string }) {
  return (
    <div>
      <h2 className="h3">Why this number</h2>
      <p className="rationale">{text}</p>
      <p className="footnote">
        Payload hash <span className="mono">{payloadHash}</span>
      </p>
    </div>
  );
}
