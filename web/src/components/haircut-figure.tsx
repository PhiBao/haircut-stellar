import { formatBps, formatUnits, formatUsd } from "@/lib/format";

export function HaircutFigure({
  liquidationValue,
  nav,
  haircutBps,
}: {
  liquidationValue: bigint;
  nav: bigint;
  haircutBps: number;
}) {
  return (
    <div>
      <div className="label">Liquidation value</div>
      <p className="figure">{formatUsd(liquidationValue)}</p>
      <div className="figure-sub">
        of {formatUsd(nav)} NAV · {formatBps(haircutBps)} haircut · {formatUnits(liquidationValue)} per unit
      </div>
    </div>
  );
}
