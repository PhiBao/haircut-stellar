import { Stamp, type StampStatus } from "./stamp";
import { formatDate, formatTusd } from "@/lib/format";

export function MemoHeader({
  name,
  issuer,
  attestationId,
  issuedAt,
  status,
  stake,
}: {
  name: string;
  issuer: string | null;
  attestationId: bigint;
  issuedAt: bigint;
  status: StampStatus;
  stake: bigint;
}) {
  return (
    <header className="memo-head">
      <div>
        <div className="label">Underwriting memo · attestation #{attestationId.toString()}</div>
        <h1 className="display" style={{ marginTop: 8 }}>
          {name}
        </h1>
        <div className="mono muted" style={{ fontSize: 13, marginTop: 6 }}>
          {issuer ?? "issuer not recorded"} · issued {formatDate(issuedAt)} · stake {formatTusd(stake)}
        </div>
      </div>
      <div className="memo-stamp">
        <Stamp status={status} animate />
      </div>
    </header>
  );
}
