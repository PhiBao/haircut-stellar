"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";

export function ResolvePanel({ attestationId }: { attestationId: number }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resolve(uphold: boolean) {
    setBusy(uphold ? "uphold" : "slash");
    setError(null);
    try {
      const res = await fetch(`/api/attestations/${attestationId}/resolve`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": token },
        body: JSON.stringify({ uphold }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "resolution failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "resolution failed");
      setBusy(null);
    }
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="label">Resolver</div>
      <p className="body muted">
        {busy === null || busy === "uphold" ? "" : ""}
        Upholding keeps the attestation active and splits the challenger&apos;s bond. Slashing
        marks the attestation as unusable and splits the underwriter&apos;s stake.
      </p>
      <label className="field">
        <span className="field-label">Admin token</span>
        <input
          className="input"
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="operator token"
          autoComplete="off"
        />
      </label>
      {error ? <div className="callout" role="alert">{error}</div> : null}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Button variant="ghost" disabled={!token || !!busy} onClick={() => resolve(true)}>
          {busy === "uphold" ? "Resolving…" : "Uphold attestation"}
        </Button>
        <Button variant="primary" disabled={!token || !!busy} onClick={() => resolve(false)}>
          {busy === "slash" ? "Resolving…" : "Slash attestation"}
        </Button>
      </div>
    </div>
  );
}
