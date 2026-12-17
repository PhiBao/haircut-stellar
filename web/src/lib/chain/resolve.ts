import { Contract, Keypair, nativeToScVal, TransactionBuilder } from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { getServer, networkPassphrase } from "./rpc";

export async function resolveOnChain(
  attestationId: bigint,
  uphold: boolean,
): Promise<{ txHash: string; ledger?: number }> {
  const cfg = getConfig();
  if (!cfg.REGISTRY_CONTRACT_ID) throw new Error("REGISTRY_CONTRACT_ID is not configured");
  if (!cfg.RESOLVER_SECRET || !cfg.RESOLVER_PUBLIC) throw new Error("resolver is not configured");
  if (!cfg.CO_RESOLVER_SECRET) {
    throw new Error("co-resolver key is not configured (resolution requires 2-of-2)");
  }

  const server = getServer();
  const source = await server.getAccount(cfg.RESOLVER_PUBLIC);
  const contract = new Contract(cfg.REGISTRY_CONTRACT_ID);

  const op = contract.call(
    "resolve",
    nativeToScVal(attestationId, { type: "u64" }),
    nativeToScVal(uphold, { type: "bool" }),
  );

  const tx = new TransactionBuilder(source, {
    fee: "2000000",
    networkPassphrase: networkPassphrase(cfg.STELLAR_NETWORK),
  })
    .addOperation(op)
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(Keypair.fromSecret(cfg.RESOLVER_SECRET));
  prepared.sign(Keypair.fromSecret(cfg.CO_RESOLVER_SECRET));
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== "PENDING") throw new Error(`resolve submission failed: ${sent.status}`);

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return { txHash: sent.hash, ledger: res.ledger };
    if (res.status === "FAILED") throw new Error(`resolve transaction failed: ${sent.hash}`);
  }
  throw new Error(`resolve transaction not confirmed: ${sent.hash}`);
}
