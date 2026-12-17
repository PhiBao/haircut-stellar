"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { connectWallet, signWithWallet } from "@/lib/wallet/freighter";
import { shortAddress } from "@/lib/format";

export function ChallengeForm({ attestationId }: { attestationId: number }) {
  const router = useRouter();
  const [evidence, setEvidence] = useState("");
  const [wallet, setWallet] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function connect() {
    setError(null);
    try {
      const address = await connectWallet();
      setWallet(address);
    } catch (err) {
      setError(err instanceof Error ? err.message : "could not connect the wallet");
    }
  }

  async function submitWithWallet(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet) return;
    setBusy("wallet");
    setError(null);
    setDone(null);
    try {
      const buildRes = await fetch("/api/tx/build-dispute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: wallet, attestationId: String(attestationId), evidence }),
      });
      const built = (await buildRes.json()) as { xdr?: string; error?: string };
      if (!buildRes.ok || !built.xdr) throw new Error(built.error ?? "could not build the challenge");

      const signed = await signWithWallet(built.xdr, wallet);

      const submitRes = await fetch("/api/tx/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          signedXdr: signed,
          address: wallet,
          kind: "dispute",
          attestationId: String(attestationId),
          evidence,
        }),
      });
      const submitted = (await submitRes.json()) as { txHash?: string; error?: string };
      if (!submitRes.ok || !submitted.txHash) {
        throw new Error(submitted.error ?? "challenge failed");
      }
      setDone(submitted.txHash);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "challenge failed");
    } finally {
      setBusy(null);
    }
  }

  async function submitDemo() {
    setBusy("demo");
    setError(null);
    setDone(null);
    try {
      const res = await fetch(`/api/attestations/${attestationId}/dispute`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ evidence }),
      });
      const data = (await res.json()) as { txHash?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "challenge failed");
      setDone(data.txHash ?? "submitted");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "challenge failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <form onSubmit={submitWithWallet} className="stack" style={{ gap: 16 }}>
        <label className="field">
          <span className="field-label">Evidence</span>
          <textarea
            className="textarea"
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            placeholder="Why is the haircut wrong? Cite the terms and the market evidence."
            required
            minLength={20}
            maxLength={4000}
          />
        </label>
        <p className="mono muted" style={{ fontSize: 11 }}>
          Challenging posts a 100 tUSDC bond. If the challenge fails, the bond is split between the
          underwriter and the treasury. If it succeeds, the underwriter&apos;s stake is slashed and the
          bond is returned.
        </p>
        {error ? <div className="callout" role="alert">{error}</div> : null}
        {done ? (
          <div className="callout" data-tone="neutral" style={{ wordBreak: "break-all" }}>
            challenge submitted · {done}
          </div>
        ) : null}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          {wallet ? (
            <Button type="submit" variant="primary" disabled={!!busy}>
              {busy === "wallet" ? "Submitting challenge…" : "Challenge with my wallet"}
            </Button>
          ) : (
            <Button type="button" variant="primary" onClick={connect} disabled={!!busy}>
              Connect Freighter to challenge
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            disabled={!!busy || evidence.trim().length < 20}
            onClick={submitDemo}
          >
            {busy === "demo" ? "Submitting…" : "Or use the demo challenger"}
          </Button>
        </div>
        {wallet ? (
          <p className="mono muted" style={{ fontSize: 11 }}>
            signing as {shortAddress(wallet)}
          </p>
        ) : null}
      </form>
      <p className="mono muted" style={{ fontSize: 11 }}>
        The contract accepts a challenge from any Stellar account. With a wallet connected you sign
        the transaction yourself; the demo challenger signs with a seeded account so the flow works
        without a funded wallet.
      </p>
    </div>
  );
}
