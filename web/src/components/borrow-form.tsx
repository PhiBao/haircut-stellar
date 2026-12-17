"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { formatUnits, formatTusd } from "@/lib/format";

export function BorrowForm({
  assetName,
  assetSac,
  collateral,
  debt,
  maxBorrow,
  walletCollateral,
  walletUsdc,
  demoUser,
}: {
  assetName: string;
  assetSac: string;
  collateral: bigint;
  debt: bigint;
  maxBorrow: bigint;
  walletCollateral: bigint;
  walletUsdc: bigint;
  demoUser: string;
}) {
  const router = useRouter();
  const [collateralAmount, setCollateralAmount] = useState("100");
  const [borrowAmount, setBorrowAmount] = useState("40");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);

  async function act(action: "deposit" | "borrow" | "repay" | "withdraw", amount: string) {
    setBusy(action);
    setError(null);
    setLast(null);
    try {
      const res = await fetch("/api/pool/action", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action,
          amount: BigInt(Math.round(Number(amount) * 1_000_0000)).toString(),
          asset: assetSac,
        }),
      });
      const data = (await res.json()) as { txHash?: string; error?: string };
      if (!res.ok || !data.txHash) throw new Error(data.error ?? "transaction failed");
      setLast(data.txHash);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "transaction failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <div className="sheet" style={{ padding: 24 }}>
        <div className="label">Demo borrower</div>
        <p className="mono muted" style={{ fontSize: 12, marginTop: 6 }}>
          {demoUser}
        </p>
        <table className="facts" style={{ marginTop: 12 }}>
          <tbody>
            <tr>
              <th scope="row">Collateral</th>
              <td className="mono">{formatUnits(collateral)} TBILL</td>
            </tr>
            <tr>
              <th scope="row">Debt</th>
              <td className="mono">{formatTusd(debt)}</td>
            </tr>
            <tr>
              <th scope="row">Max borrow</th>
              <td className="mono">{formatTusd(maxBorrow)}</td>
            </tr>
            <tr>
              <th scope="row">Wallet TBILL</th>
              <td className="mono">{formatUnits(walletCollateral)}</td>
            </tr>
            <tr>
              <th scope="row">Wallet tUSDC</th>
              <td className="mono">{formatTusd(walletUsdc)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="sheet" style={{ padding: 24 }}>
        <div className="label" style={{ marginBottom: 12 }}>
          {assetName}
        </div>
        <div className="form-grid">
          <label className="field">
            <span className="field-label">Collateral to deposit (TBILL)</span>
            <input
              className="input"
              value={collateralAmount}
              onChange={(e) => setCollateralAmount(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <label className="field">
            <span className="field-label">tUSDC to borrow</span>
            <input
              className="input"
              value={borrowAmount}
              onChange={(e) => setBorrowAmount(e.target.value)}
              inputMode="decimal"
            />
          </label>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
          <Button variant="ghost" disabled={!!busy} onClick={() => act("deposit", collateralAmount)}>
            {busy === "deposit" ? "Depositing…" : "Deposit collateral"}
          </Button>
          <Button variant="primary" disabled={!!busy} onClick={() => act("borrow", borrowAmount)}>
            {busy === "borrow" ? "Borrowing…" : "Borrow"}
          </Button>
          <Button variant="ghost" disabled={!!busy} onClick={() => act("repay", borrowAmount)}>
            {busy === "repay" ? "Repaying…" : "Repay"}
          </Button>
          <Button
            variant="ghost"
            disabled={!!busy}
            onClick={() => act("withdraw", collateralAmount)}
          >
            {busy === "withdraw" ? "Withdrawing…" : "Withdraw collateral"}
          </Button>
        </div>
        {error ? <div className="callout" role="alert" style={{ marginTop: 16 }}>{error}</div> : null}
        {last ? (
          <p className="footnote" style={{ wordBreak: "break-all" }}>
            transaction {last}
          </p>
        ) : null}
        <p className="mono muted" style={{ fontSize: 11, marginTop: 16 }}>
          This demo executes real testnet transactions from a seeded borrower account so the flow
          works without a funded wallet. The pool contract accepts any account.
        </p>
      </div>
    </div>
  );
}
