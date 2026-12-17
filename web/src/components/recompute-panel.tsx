"use client";

import { useState } from "react";
import { Button } from "@/components/button";

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortDeep(value));
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function RecomputePanel({
  payload,
  expectedHash,
}: {
  payload: unknown;
  expectedHash: string;
}) {
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "working" }
    | { kind: "done"; computed: string; match: boolean }
    | { kind: "error"; message: string }
  >({ kind: "idle" });

  async function recompute() {
    setState({ kind: "working" });
    try {
      const computed = await sha256Hex(canonicalJson(payload));
      setState({ kind: "done", computed, match: computed === expectedHash });
    } catch (err) {
      setState({
        kind: "error",
        message: err instanceof Error ? err.message : "recomputation failed",
      });
    }
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="label">Recompute the payload hash</div>
      <p className="body muted measure">
        The hash binds the published memo to the on-chain attestation. Recompute it here, in your
        browser, from the canonical JSON of the report — no trust in this server required.
      </p>
      <div>
        <Button variant="ghost" onClick={recompute} disabled={state.kind === "working"}>
          {state.kind === "working" ? "Recomputing…" : "Recompute SHA-256"}
        </Button>
      </div>
      {state.kind === "done" ? (
        <div className="callout" data-tone="neutral">
          computed <span className="mono">{state.computed}</span>
          <br />
          expected <span className="mono">{expectedHash}</span>
          <br />
          <strong>{state.match ? "MATCH — this memo is the attested memo." : "MISMATCH — do not trust this page."}</strong>
        </div>
      ) : null}
      {state.kind === "error" ? (
        <div className="callout" role="alert">{state.message}</div>
      ) : null}
      <details>
        <summary className="label" style={{ cursor: "pointer" }}>
          Canonical JSON hashed
        </summary>
        <pre className="mono" style={{ fontSize: 11, overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
          {canonicalJson(payload)}
        </pre>
      </details>
    </div>
  );
}
