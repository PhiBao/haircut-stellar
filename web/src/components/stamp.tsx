export type StampStatus = "active" | "disputed" | "slashed" | "stale";

const labels: Record<StampStatus, string> = {
  active: "Active",
  disputed: "Disputed",
  slashed: "Slashed",
  stale: "Stale",
};

export function Stamp({
  status,
  animate = false,
  label,
}: {
  status: StampStatus;
  animate?: boolean;
  label?: string;
}) {
  return (
    <span className="stamp" data-status={status} data-animate={animate ? "true" : undefined}>
      {label ?? labels[status]}
    </span>
  );
}
