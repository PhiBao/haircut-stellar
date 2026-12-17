import { getDb } from "./client";

export type AssetRow = {
  id: string;
  slug: string;
  name: string;
  issuer_name: string | null;
  asset_code: string | null;
  asset_issuer: string | null;
  sac_address: string;
  created_at: Date;
};

export type DocumentRow = {
  id: string;
  asset_id: string;
  filename: string;
  mime: string;
  sha256: string;
  created_at: Date;
};

export type RunRow = {
  id: string;
  asset_id: string;
  status: "draft" | "attested" | "failed";
  payload: unknown;
  payload_hash: string;
  model: string | null;
  capability: string;
  created_at: Date;
};

export type AttestationRow = {
  id: number;
  asset_id: string;
  run_id: string | null;
  underwriter: string;
  stake_amount: string;
  tx_hash: string;
  ledger: number | null;
  expires_at: Date;
  status: string;
  created_at: Date;
};

export type DisputeRow = {
  id: number;
  attestation_id: number;
  disputer: string;
  bond: string;
  evidence_hash: string;
  evidence_text: string;
  tx_hash: string;
  status: string;
  resolved_tx: string | null;
  created_at: Date;
};

export function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "asset"}-${suffix}`;
}

export async function createAsset(input: {
  name: string;
  issuerName?: string;
  assetCode?: string;
  assetIssuer?: string;
  sacAddress: string;
}): Promise<AssetRow> {
  const sql = getDb();
  const slug = slugify(input.name);
  const rows = await sql<AssetRow[]>`
    insert into assets (slug, name, issuer_name, asset_code, asset_issuer, sac_address)
    values (${slug}, ${input.name}, ${input.issuerName ?? null}, ${input.assetCode ?? null},
            ${input.assetIssuer ?? null}, ${input.sacAddress})
    returning *
  `;
  return rows[0]!;
}

export async function getAssetBySlug(slug: string): Promise<AssetRow | null> {
  const sql = getDb();
  const rows = await sql<AssetRow[]>`select * from assets where slug = ${slug} limit 1`;
  return rows[0] ?? null;
}

export async function getAssetById(id: string): Promise<AssetRow | null> {
  const sql = getDb();
  const rows = await sql<AssetRow[]>`select * from assets where id = ${id} limit 1`;
  return rows[0] ?? null;
}

export async function listAssets(): Promise<AssetRow[]> {
  const sql = getDb();
  return sql<AssetRow[]>`select * from assets order by created_at desc limit 50`;
}

export async function addDocument(input: {
  assetId: string;
  filename: string;
  mime: string;
  sha256: string;
  ciphertext: Buffer;
  iv: Buffer;
  tag: Buffer;
}): Promise<DocumentRow> {
  const sql = getDb();
  const rows = await sql<DocumentRow[]>`
    insert into documents (asset_id, filename, mime, sha256, ciphertext, iv, tag)
    values (${input.assetId}, ${input.filename}, ${input.mime}, ${input.sha256},
            ${input.ciphertext}, ${input.iv}, ${input.tag})
    returning id, asset_id, filename, mime, sha256, created_at
  `;
  return rows[0]!;
}

export async function listDocuments(assetId: string): Promise<DocumentRow[]> {
  const sql = getDb();
  return sql<DocumentRow[]>`
    select id, asset_id, filename, mime, sha256, created_at
    from documents where asset_id = ${assetId} order by created_at asc
  `;
}

export async function listDocumentCiphertexts(assetId: string) {
  const sql = getDb();
  return sql<{ id: string; filename: string; ciphertext: Buffer; iv: Buffer; tag: Buffer }[]>`
    select id, filename, ciphertext, iv, tag from documents where asset_id = ${assetId}
  `;
}

export async function createRun(input: {
  assetId: string;
  payload: unknown;
  payloadHash: string;
  model: string | null;
}): Promise<RunRow> {
  const sql = getDb();
  const capability = crypto.randomUUID();
  const rows = await sql<RunRow[]>`
    insert into underwriting_runs (asset_id, status, payload, payload_hash, model, capability)
    values (${input.assetId}, 'draft', ${sql.json(input.payload as never)}, ${input.payloadHash}, ${input.model}, ${capability})
    returning *
  `;
  return rows[0]!;
}

export async function findRunByPayloadHash(payloadHash: string): Promise<
  (RunRow & { asset_name: string; asset_slug: string; sac_address: string }) | null
> {
  const sql = getDb();
  const rows = await sql<(RunRow & { asset_name: string; asset_slug: string; sac_address: string })[]>`
    select r.*, s.name as asset_name, s.slug as asset_slug, s.sac_address
    from underwriting_runs r join assets s on s.id = r.asset_id
    where r.payload_hash = ${payloadHash} limit 1
  `;
  return rows[0] ?? null;
}

export async function getRun(id: string): Promise<RunRow | null> {
  const sql = getDb();
  const rows = await sql<RunRow[]>`select * from underwriting_runs where id = ${id} limit 1`;
  return rows[0] ?? null;
}

export async function latestRun(assetId: string): Promise<RunRow | null> {
  const sql = getDb();
  const rows = await sql<RunRow[]>`
    select * from underwriting_runs where asset_id = ${assetId} order by created_at desc limit 1
  `;
  return rows[0] ?? null;
}

export async function setRunStatus(id: string, status: RunRow["status"]): Promise<void> {
  const sql = getDb();
  await sql`update underwriting_runs set status = ${status} where id = ${id}`;
}

export async function upsertAttestation(input: {
  id: number;
  assetId: string;
  runId: string | null;
  underwriter: string;
  stakeAmount: string;
  txHash: string;
  ledger: number | null;
  expiresAt: Date;
  status?: string;
}): Promise<AttestationRow> {
  const sql = getDb();
  const rows = await sql<AttestationRow[]>`
    insert into attestations (id, asset_id, run_id, underwriter, stake_amount, tx_hash, ledger, expires_at, status)
    values (${input.id}, ${input.assetId}, ${input.runId}, ${input.underwriter}, ${input.stakeAmount},
            ${input.txHash}, ${input.ledger}, ${input.expiresAt}, ${input.status ?? "active"})
    on conflict (id) do update set
      tx_hash = excluded.tx_hash, ledger = excluded.ledger, status = excluded.status
    returning *
  `;
  const row = rows[0]!;
  return { ...row, id: Number(row.id) };
}

export async function getAttestation(id: number): Promise<AttestationRow | null> {
  const sql = getDb();
  const rows = await sql<AttestationRow[]>`select * from attestations where id = ${id} limit 1`;
  const row = rows[0];
  return row ? { ...row, id: Number(row.id) } : null;
}

export async function getAttestationSafe(id: number): Promise<AttestationRow | null> {
  try {
    return await getAttestation(id);
  } catch {
    return null;
  }
}

export async function latestAttestationForAsset(assetId: string): Promise<AttestationRow | null> {
  const sql = getDb();
  const rows = await sql<AttestationRow[]>`
    select * from attestations where asset_id = ${assetId} order by id desc limit 1
  `;
  const row = rows[0];
  return row ? { ...row, id: Number(row.id) } : null;
}

export async function listAttestations(): Promise<AttestationRow[]> {
  const sql = getDb();
  return sql<AttestationRow[]>`select * from attestations order by created_at desc limit 50`;
}

export type AttestationWithAsset = AttestationRow & {
  asset_name: string;
  asset_slug: string;
  sac_address: string;
};

export async function listAttestationsWithAssets(): Promise<AttestationWithAsset[]> {
  const sql = getDb();
  const rows = await sql<AttestationWithAsset[]>`
    select a.id, a.asset_id, a.run_id, a.underwriter, a.stake_amount, a.tx_hash, a.ledger,
           a.expires_at, a.status, a.created_at,
           s.name as asset_name, s.slug as asset_slug, s.sac_address
    from attestations a join assets s on s.id = a.asset_id
    order by a.created_at desc limit 50
  `;
  return rows.map((r) => ({ ...r, id: Number(r.id) }));
}

export async function createDispute(input: {
  id: number;
  attestationId: number;
  disputer: string;
  bond: string;
  evidenceHash: string;
  evidenceText: string;
  txHash: string;
}): Promise<DisputeRow> {
  const sql = getDb();
  const rows = await sql<DisputeRow[]>`
    insert into disputes (id, attestation_id, disputer, bond, evidence_hash, evidence_text, tx_hash)
    values (${input.id}, ${input.attestationId}, ${input.disputer}, ${input.bond},
            ${input.evidenceHash}, ${input.evidenceText}, ${input.txHash})
    returning *
  `;
  const row = rows[0]!;
  return { ...row, id: Number(row.id) };
}

export async function getDisputeByAttestation(attestationId: number): Promise<DisputeRow | null> {
  const sql = getDb();
  const rows = await sql<DisputeRow[]>`
    select * from disputes where attestation_id = ${attestationId} order by created_at desc limit 1
  `;
  const row = rows[0];
  return row ? { ...row, id: Number(row.id) } : null;
}

export async function getDispute(id: number): Promise<DisputeRow | null> {
  const sql = getDb();
  const rows = await sql<DisputeRow[]>`select * from disputes where id = ${id} limit 1`;
  const row = rows[0];
  return row ? { ...row, id: Number(row.id) } : null;
}

export async function listDisputes(): Promise<DisputeRow[]> {
  const sql = getDb();
  return sql<DisputeRow[]>`select * from disputes order by created_at desc limit 50`;
}

export async function resolveDispute(id: number, resolvedTx: string, status: string): Promise<void> {
  const sql = getDb();
  await sql`update disputes set status = ${status}, resolved_tx = ${resolvedTx} where id = ${id}`;
}
