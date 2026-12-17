"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { connectWallet, signWithWallet } from "@/lib/wallet/freighter";
import { formatUnits, formatTusd, shortAddress } from "@/lib/format";

type Action = "deposit" | "borrow" | "repay" | "withdraw";

type WalletPosition = {
  collateral: bigint;
  debt: bigint;
  maxBorrow: bigint;
  tbill: bigint;
  tusdc: bigint;
};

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
  const [wallet, setWallet] = useState<string | null>(null);
  const [walletPos, setWalletPos] = useState<WalletPosition | null>(null);

  const loadWalletPosition = useCallback(async (address: string) => {
    try {
      const res = await fetch(`/api/pool/position?address=${encodeURIComponent(address)}`);
      const data = (await res.json()) as {
        position: { collateral: string; debt: string; maxBorrow: string } | null;
        tbill: string;
        tusdc: string;
      };
      setWalletPos({
        collateral: BigInt(data.position?.collateral ?? "0"),
        debt: BigInt(data.position?.debt ?? "0"),
        maxBorrow: BigInt(data.position?.maxBorrow ?? "0"),
        tbill: BigInt(data.tbill),
        tusdc: BigInt(data.tusdc),
      });
    } catch {
      setWalletPos(null);
    }
  }, []);

  useEffect(() => {
    if (wallet) void loadWalletPosition(wallet);
  }, [wallet, loadWalletPosition]);

  async function connect() {
    setError(null);
    try {
      const address = await connectWallet();
      setWallet(address);
    } catch (err) {
      setError(err instanceof Error ? err.message : "could not connect the wallet");
    }
  }

  function toUnits(amount: string): bigint {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) throw new Error("enter a positive amount");
    return BigInt(Math.round(value * 1_000_0000));
  }

  async function actDemo(action: Action, amount: string) {
    const res = await fetch("/api/pool/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, amount: toUnits(amount).toString(), asset: assetSac }),
    });
    const data = (await res.json()) as { txHash?: string; error?: string };
    if (!res.ok || !data.txHash) throw new Error(data.error ?? "transaction failed");
    return data.txHash;
  }

  async function actWallet(action: Action, amount: string) {
    if (!wallet) throw new Error("connect a wallet first");
    const units = toUnits(amount).toString();
    const buildRes = await fetch("/api/tx/build-pool", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: wallet, action, amount: units, asset: assetSac }),
    });
    const built = (await buildRes.json()) as { xdr?: string; error?: string };
    if (!buildRes.ok || !built.xdr) throw new Error(built.error ?? "could not build the transaction");

    const signed = await signWithWallet(built.xdr, wallet);

    const submitRes = await fetch("/api/tx/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ signedXdr: signed, address: wallet, kind: "pool", action }),
    });
    const submitted = (await submitRes.json()) as { txHash?: string; error?: string };
    if (!submitRes.ok || !submitted.txHash) {
      throw new Error(submitted.error ?? "transaction failed");
    }
    return submitted.txHash;
  }

  async function act(action: Action, amount: string) {
    setBusy(action);
    setError(null);
    setLast(null);
    try {
      const txHash = wallet ? await actWallet(action, amount) : await actDemo(action, amount);
      setLast(txHash);
      if (wallet) await loadWalletPosition(wallet);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "transaction failed");
    } finally {
      setBusy(null);
    }
  }

  const shown = wallet && walletPos ? walletPos : null;
  const displayCollateral = shown ? shown.collateral : collateral;
  const displayDebt = shown ? shown.debt : debt;
  const displayMax = shown ? shown.maxBorrow : maxBorrow;
  const displayTbill = shown ? shown.tbill : walletCollateral;
  const displayTusdc = shown ? shown.tusdc : walletUsdc;

  return (
    <div className="stack">
      <div className="sheet" style={{ padding: 24 }}>
        <div className="label">{wallet ? "Your wallet position" : "Demo borrower"}</div>
        <p className="mono muted" style={{ fontSize: 12, marginTop: 6 }}>
          {wallet ? shortAddress(wallet) : demoUser}
        </p>
        {!wallet ? (
          <div style={{ marginTop: 12 }}>
            <Button variant="ghost" onClick={connect} disabled={!!busy}>
              Connect Freighter to use your own wallet
            </Button>
          </div>
        ) : null}
        <table className="facts" style={{ marginTop: 12 }}>
          <tbody>
            <tr>
              <th scope="row">Collateral</th>
              <td className="mono">{formatUnits(displayCollateral)} TBILL</td>
            </tr>
            <tr>
              <th scope="row">Debt</th>
              <td className="mono">{formatTusd(displayDebt)}</td>
            </tr>
            <tr>
              <th scope="row">Max borrow</th>
              <td className="mono">{formatTusd(displayMax)}</td>
            </tr>
            <tr>
              <th scope="row">Wallet TBILL</th>
              <td className="mono">{formatUnits(displayTbill)}</td>
            </tr>
            <tr>
              <th scope="row">Wallet tUSDC</th>
              <td className="mono">{formatTusd(displayTusdc)}</td>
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
          {wallet
            ? "Transactions are built server-side, signed in your wallet, and relayed. The server never holds your key."
            : "Without a wallet connected, the demo borrower signs for you on testnet so the flow works. Connect Freighter to act with your own account — the pool contract accepts any account."}
        </p>
      </div>
    </div>
  );
}
