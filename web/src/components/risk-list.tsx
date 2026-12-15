import type { RiskFactor } from "@/lib/llm/schema";

const LABELS: Record<string, string> = {
  ISSUER_CONTROL: "Issuer control",
  TRANSFER_RESTRICTION: "Transfer restriction",
  REDEMPTION_WINDOW: "Redemption window",
  HOLDER_CONCENTRATION: "Holder concentration",
  MARKET_DEPTH: "Market depth",
  WRAPPER_BRIDGE: "Wrapper / bridge",
  PROTOCOL: "Protocol",
  CREDIT_QUALITY: "Credit quality",
  CURRENCY: "Currency",
  OTHER: "Other",
};

export function RiskList({ factors }: { factors: RiskFactor[] }) {
  return (
    <ol className="risks">
      {factors.map((f, i) => (
        <li key={`${f.code}-${i}`}>
          <div className="risk-head">
            <span className="risk-code">{LABELS[f.code] ?? f.code}</span>
            <span className="risk-sev" data-sev={f.severity}>
              {f.severity}
            </span>
          </div>
          <p className="risk-note">{f.note}</p>
        </li>
      ))}
    </ol>
  );
}
