import { afterAll, describe, expect, it } from "vitest";

try {
  process.loadEnvFile(new URL("../../../.env.local", import.meta.url).pathname);
} catch {
  // CI provides DATABASE_URL directly
}

const {
  createAsset,
  getAssetBySlug,
  addDocument,
  listDocuments,
  createRun,
  latestRun,
  setRunStatus,
  upsertAttestation,
  getAttestation,
  createDispute,
  getDispute,
  resolveDispute,
  slugify,
} = await import("./repo");
const { getDb, closeDb } = await import("./client");

const createdAssetIds: string[] = [];
const attestationIds: number[] = [];

afterAll(async () => {
  const sql = getDb();
  for (const id of attestationIds) {
    await sql`delete from disputes where attestation_id = ${id}`;
    await sql`delete from attestations where id = ${id}`;
  }
  for (const id of createdAssetIds) {
    await sql`delete from assets where id = ${id}`;
  }
  await closeDb();
});

describe.skipIf(!process.env.DATABASE_URL)("repository", () => {
  it("slugifies names with a suffix", () => {
    const slug = slugify("Treasury Bill Fund!");
    expect(slug).toMatch(/^treasury-bill-fund-[a-z0-9]{5}$/);
  });

  it("creates an asset, documents, a run, an attestation and a dispute", async () => {
    const asset = await createAsset({
      name: "Repo Test Asset",
      issuerName: "Test Issuer",
      assetCode: "TBILL",
      assetIssuer: "GAAAA",
      sacAddress: "CAAAA",
    });
    createdAssetIds.push(asset.id);

    const found = await getAssetBySlug(asset.slug);
    expect(found?.id).toBe(asset.id);

    const doc = await addDocument({
      assetId: asset.id,
      filename: "prospectus.pdf",
      mime: "application/pdf",
      sha256: "abc123",
      ciphertext: Buffer.from("cipher"),
      iv: Buffer.from("iv"),
      tag: Buffer.from("tag"),
    });
    expect(doc.sha256).toBe("abc123");
    expect((await listDocuments(asset.id)).length).toBe(1);

    const run = await createRun({
      assetId: asset.id,
      payload: { haircut_bps: 1000 },
      payloadHash: "deadbeef",
      model: "test-model",
    });
    expect((await latestRun(asset.id))?.id).toBe(run.id);
    await setRunStatus(run.id, "attested");
    expect((await latestRun(asset.id))?.status).toBe("attested");

    const attId = 900000 + Math.floor(Math.random() * 9999);
    attestationIds.push(attId);
    const att = await upsertAttestation({
      id: attId,
      assetId: asset.id,
      runId: run.id,
      underwriter: "GUNDER",
      stakeAmount: "500000000",
      txHash: "txhash",
      ledger: 123,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    expect(att.id).toBe(attId);
    expect((await getAttestation(attId))?.tx_hash).toBe("txhash");

    const dispute = await createDispute({
      id: attId,
      attestationId: attId,
      disputer: "GDISP",
      bond: "100000000",
      evidenceHash: "evhash",
      evidenceText: "the haircut is wrong",
      txHash: "dtx",
    });
    expect(dispute.status).toBe("open");
    await resolveDispute(attId, "rtx", "rejected");
    const resolved = await getDispute(attId);
    expect(resolved?.status).toBe("rejected");
    expect(resolved?.resolved_tx).toBe("rtx");
  });
});
