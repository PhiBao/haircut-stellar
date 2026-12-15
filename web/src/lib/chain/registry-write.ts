import {
  Contract,
  Keypair,
  nativeToScVal,
  rpc,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { getServer, networkPassphrase } from "./rpc";

export type AttestInput = {
  underwriterPublic: string;
  assetSac: string;
  payloadHashHex: string;
  nav: bigint;
  liquidationValue: bigint;
  maxLtvBps: number;
  confidence: number;
  expiresAt: bigint;
  stake: bigint;
};

export async function attestOnChain(
  input: AttestInput,
): Promise<{ txHash: string; ledger?: number }> {
  const cfg = getConfig();
  if (!cfg.REGISTRY_CONTRACT_ID) throw new Error("REGISTRY_CONTRACT_ID is not configured");
  if (!cfg.UNDERWRITER_SECRET) throw new Error("UNDERWRITER_SECRET is not configured");

  const server = getServer();
  const source = await server.getAccount(input.underwriterPublic);
  const contract = new Contract(cfg.REGISTRY_CONTRACT_ID);

  const op = contract.call(
    "attest",
    nativeToScVal(input.underwriterPublic, { type: "address" }),
    nativeToScVal(input.assetSac, { type: "address" }),
    nativeToScVal(Buffer.from(input.payloadHashHex, "hex"), { type: "bytes" }),
    nativeToScVal(input.nav, { type: "i128" }),
    nativeToScVal(input.liquidationValue, { type: "i128" }),
    nativeToScVal(input.maxLtvBps, { type: "u32" }),
    nativeToScVal(input.confidence, { type: "u32" }),
    nativeToScVal(input.expiresAt, { type: "u64" }),
    nativeToScVal(input.stake, { type: "i128" }),
  );

  const tx = new TransactionBuilder(source, {
    fee: "2000000",
    networkPassphrase: networkPassphrase(cfg.STELLAR_NETWORK),
  })
    .addOperation(op)
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(Keypair.fromSecret(cfg.UNDERWRITER_SECRET));
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== "PENDING") {
    throw new Error(`attest submission failed: ${sent.status}`);
  }

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return { txHash: sent.hash, ledger: res.ledger };
    if (res.status === "FAILED") {
      const codes = res.resultXdr ? "see explorer" : "unknown";
      throw new Error(`attest transaction failed (${codes}): ${sent.hash}`);
    }
  }
  throw new Error(`attest transaction not confirmed: ${sent.hash}`);
}

export async function submitSignedXdr(xdr: string): Promise<{ hash: string; ledger?: number }> {
  const cfg = getConfig();
  const server = getServer();
  const { Transaction } = await import("@stellar/stellar-sdk");
  const tx = new Transaction(xdr, networkPassphrase(cfg.STELLAR_NETWORK));
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`submission failed: ${sent.status}`);
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return { hash: sent.hash, ledger: res.ledger };
    if (res.status === "FAILED") throw new Error(`transaction failed: ${sent.hash}`);
  }
  throw new Error(`transaction not confirmed: ${sent.hash}`);
}

export type { rpc };
