import {
  Contract,
  Keypair,
  nativeToScVal,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { getServer, networkPassphrase } from "./rpc";

export type DisputeInput = {
  challengerPublic: string;
  challengerSecret: string;
  attestationId: bigint;
  bond: bigint;
  evidenceHashHex: string;
};

export async function disputeOnChain(
  input: DisputeInput,
): Promise<{ txHash: string; disputeId: number; ledger?: number }> {
  const cfg = getConfig();
  if (!cfg.REGISTRY_CONTRACT_ID) throw new Error("REGISTRY_CONTRACT_ID is not configured");

  const server = getServer();
  const source = await server.getAccount(input.challengerPublic);
  const contract = new Contract(cfg.REGISTRY_CONTRACT_ID);

  const op = contract.call(
    "dispute",
    nativeToScVal(input.challengerPublic, { type: "address" }),
    nativeToScVal(input.attestationId, { type: "u64" }),
    nativeToScVal(input.bond, { type: "i128" }),
    nativeToScVal(Buffer.from(input.evidenceHashHex, "hex"), { type: "bytes" }),
  );

  const tx = new TransactionBuilder(source, {
    fee: "2000000",
    networkPassphrase: networkPassphrase(cfg.STELLAR_NETWORK),
  })
    .addOperation(op)
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(Keypair.fromSecret(input.challengerSecret));
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== "PENDING") throw new Error(`dispute submission failed: ${sent.status}`);

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") {
      const ret = res.returnValue;
      const disputeId = ret ? Number((await import("@stellar/stellar-sdk")).scValToNative(ret)) : 0;
      return { txHash: sent.hash, disputeId, ledger: res.ledger };
    }
    if (res.status === "FAILED") throw new Error(`dispute transaction failed: ${sent.hash}`);
  }
  throw new Error(`dispute transaction not confirmed: ${sent.hash}`);
}
