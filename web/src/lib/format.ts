const UNIT = 1_000_0000;

export function formatUnits(value: bigint, decimals = 2): string {
  const whole = value / BigInt(UNIT);
  const frac = value % BigInt(UNIT);
  const fracStr = frac.toString().padStart(7, "0").slice(0, decimals);
  return decimals > 0 ? `${whole}.${fracStr}` : `${whole}`;
}

export function formatUsd(value: bigint, decimals = 2): string {
  return `$${formatUnits(value, decimals)}`;
}

/** Self-issued test dollar (tUSDC). Labelled everywhere so it is never confused with Circle USDC. */
export function formatTusd(value: bigint, decimals = 2): string {
  return `${formatUnits(value, decimals)} tUSDC`;
}

export function formatBps(bps: number): string {
  return `${(bps / 100).toFixed(1)}%`;
}

export function formatDate(value: bigint | number | Date): string {
  const ms = value instanceof Date ? value.getTime() : Number(value) * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function formatDateTime(value: bigint | number | Date): string {
  const ms = value instanceof Date ? value.getTime() : Number(value) * 1000;
  return new Date(ms).toISOString().replace("T", " ").slice(0, 16) + "Z";
}

export function shortHash(hash: string, head = 8, tail = 6): string {
  if (hash.length <= head + tail + 1) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

export function shortAddress(address: string): string {
  return shortHash(address, 5, 5);
}
