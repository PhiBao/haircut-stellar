"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";

export function ChallengeForm({ attestationId }: { attestationId: number }) {
  const router = useRouter();
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/attestations/${attestationId}/dispute`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ evidence }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "challenge failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "challenge failed");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: 16 }}>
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
      <div>
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Submitting challenge…" : "Challenge with demo challenger"}
        </Button>
      </div>
      <p className="mono muted" style={{ fontSize: 11 }}>
        The contract accepts a challenge from any Stellar account. This demo signs with the seeded
        challenger account so a judge can complete the flow without a funded wallet.
      </p>
    </form>
  );
}
