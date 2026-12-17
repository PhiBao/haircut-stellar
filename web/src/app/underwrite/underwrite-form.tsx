"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/field";
import { FileDrop } from "@/components/file-drop";
import { Button, LinkButton } from "@/components/button";
import { Sheet } from "@/components/sheet";
import { RiskList } from "@/components/risk-list";
import { publishAttestation } from "./actions";
import type { RawReport } from "@/lib/llm/schema";
import { formatBps, formatUnits } from "@/lib/format";

type Phase = "form" | "uploading" | "underwriting" | "ready" | "publishing" | "published";

type SampleAsset = {
  name: string;
  issuerName: string;
  assetCode: string;
  assetIssuer: string;
  sacAddress: string;
};

export function UnderwriteForm({
  demoMode,
  sample,
}: {
  demoMode: boolean;
  sample?: SampleAsset;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [form, setForm] = useState({
    name: "",
    issuerName: "",
    assetCode: "TBILL",
    assetIssuer: "",
    sacAddress: "",
  });
  const [asset, setAsset] = useState<{ id: string; slug: string } | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [publishToken, setPublishToken] = useState<string | null>(null);
  const [report, setReport] = useState<RawReport | null>(null);
  const [result, setResult] = useState<{ txHash: string; attestationId: number } | null>(null);

  const busy = phase !== "form" && phase !== "ready" && phase !== "published";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (files.length === 0) return setError("Add at least one PDF.");
    if (!form.sacAddress) return setError("The SAC address is required.");

    setPhase("uploading");
    try {
      const body = new FormData();
      body.set("name", form.name);
      body.set("issuerName", form.issuerName);
      body.set("assetCode", form.assetCode);
      body.set("assetIssuer", form.assetIssuer);
      body.set("sacAddress", form.sacAddress);
      for (const f of files) body.append("files", f);

      const createRes = await fetch("/api/assets", { method: "POST", body });
      const created = (await createRes.json()) as {
        asset?: { id: string; slug: string };
        error?: string;
      };
      if (!createRes.ok || !created.asset) throw new Error(created.error ?? "upload failed");

      setAsset(created.asset);
      setPhase("underwriting");

      const runRes = await fetch(`/api/assets/${created.asset.id}/underwrite`, { method: "POST" });
      const run = (await runRes.json()) as {
        runId?: string;
        publishToken?: string;
        report?: RawReport;
        error?: string;
      };
      if (!runRes.ok || !run.report || !run.runId) throw new Error(run.error ?? "underwriting failed");

      setRunId(run.runId);
      setPublishToken(run.publishToken ?? null);
      setReport(run.report);
      setPhase("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "something failed");
      setPhase("form");
    }
  }

  async function useSample() {
    if (!sample) return;
    setError(null);
    setForm({ ...sample });
    try {
      const res = await fetch("/sample-prospectus.pdf");
      if (!res.ok) throw new Error("could not load the sample prospectus");
      const blob = await res.blob();
      setFiles([new File([blob], "sample-prospectus.pdf", { type: "application/pdf" })]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "could not load the sample prospectus");
    }
  }

  async function publish() {
    if (!asset || !runId || !publishToken) return;
    setPhase("publishing");
    setError(null);
    const res = await publishAttestation(asset.id, runId, publishToken);
    if (!res.ok) {
      setError(res.error);
      setPhase("ready");
      return;
    }
    setResult({ txHash: res.txHash, attestationId: res.attestationId });
    setPhase("published");
    router.refresh();
  }

  if (phase === "published" && result && asset) {
    return (
      <div className="stack">
        <h1 className="display">Attestation #{result.attestationId} published</h1>
        <p className="prose">
          The underwriter has staked money on this memo. It is now live on-chain and consumable by
          lending contracts.
        </p>
        <p className="mono muted" style={{ wordBreak: "break-all" }}>
          {result.txHash}
        </p>
        <LinkButton href={`/assets/${asset.slug}`} variant="primary">
          Read the memo
        </LinkButton>
      </div>
    );
  }

  return (
    <div className="stack">
      <div>
        <div className="label">Issuer flow</div>
        <h1 className="display">Underwrite an asset</h1>
        <p className="prose">
          Submit a tokenized asset and its offering documents. The engine reads the documents,
          checks the issuer controls on-chain, and writes a memo. Publishing stakes the
          underwriter&apos;s money on the numbers.
        </p>
      </div>

      {demoMode ? (
        <div className="callout" data-tone="neutral">
          Demo mode is on. Without an LLM key, new assets cannot be underwritten live; seeded
          assets still return their stored memos.
        </div>
      ) : null}

      <Sheet>
        <form onSubmit={submit} className="stack" style={{ gap: 20 }}>
          <div className="form-grid">
            <Field
              label="Asset name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Treasury Bill Fund"
            />
            <Field
              label="Issuer"
              value={form.issuerName}
              onChange={(e) => setForm({ ...form, issuerName: e.target.value })}
              placeholder="Franklin Templeton"
            />
            <Field
              label="Asset code"
              value={form.assetCode}
              onChange={(e) => setForm({ ...form, assetCode: e.target.value })}
              placeholder="TBILL"
            />
            <Field
              label="Issuer account"
              value={form.assetIssuer}
              onChange={(e) => setForm({ ...form, assetIssuer: e.target.value })}
              placeholder="G..."
              hint="The Stellar account that issued the asset"
            />
            <Field
              label="SAC address"
              required
              value={form.sacAddress}
              onChange={(e) => setForm({ ...form, sacAddress: e.target.value })}
              placeholder="C..."
              hint="The Stellar Asset Contract address of the token"
            />
          </div>
          <FileDrop files={files} onFiles={setFiles} />
          {sample ? (
            <div>
              <Button type="button" variant="ghost" onClick={useSample} disabled={busy}>
                Fill fields and attach the sample prospectus
              </Button>
            </div>
          ) : null}
          {error ? <div className="callout" role="alert">{error}</div> : null}
          <div>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Working…" : "Underwrite"}
            </Button>
          </div>
        </form>
      </Sheet>

      {busy ? (
        <div className="label" aria-live="polite">
          {phase === "uploading"
            ? "Uploading documents…"
            : phase === "underwriting"
              ? "Underwriting — reading documents and issuer controls…"
              : phase === "publishing"
                ? "Publishing attestation…"
                : "Working…"}
        </div>
      ) : null}

      {phase === "ready" && report ? (
        <Sheet>
          <div className="label">Draft memo</div>
          <div className="report-grid" style={{ marginTop: 16 }}>
            <div>
              <div className="label">Liquidation value</div>
              <p className="figure">${report.liquidation_value.toFixed(2)}</p>
              <div className="figure-sub">
                of ${report.reference_value.toFixed(2)} NAV · {formatBps(report.haircut_bps)} haircut
              </div>
            </div>
            <table className="facts">
              <tbody>
                <tr>
                  <th scope="row">Max LTV</th>
                  <td className="mono">{formatBps(report.max_ltv_bps)}</td>
                </tr>
                <tr>
                  <th scope="row">Confidence</th>
                  <td>{report.confidence.toUpperCase()}</td>
                </tr>
                <tr>
                  <th scope="row">Stake · tUSDC</th>
                  <td className="mono">{formatUnits(500000000n)} tUSDC</td>
                </tr>
              </tbody>
            </table>
          </div>
          <hr className="rule" style={{ margin: "24px 0" }} />
          <p className="rationale">{report.rationale}</p>
          <hr className="rule" style={{ margin: "24px 0" }} />
          <RiskList factors={report.risk_factors} />
          <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
            <Button variant="primary" onClick={publish}>
              Publish attestation
            </Button>
            <Button variant="ghost" onClick={() => window.location.reload()}>
              Discard
            </Button>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
