import { Contract, Keypair, nativeToScVal, TransactionBuilder } from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { getServer, networkPassphrase } from "./rpc";

export type PoolAction = "deposit" | "borrow" | "repay" | "withdraw";

export async function poolAction(input: {
  action: PoolAction;
  amount: bigint;
  asset?: string;
}): Promise<{ txHash: string; ledger?: number }> {
  const cfg = getConfig();
  if (!cfg.POOL_CONTRACT_ID) throw new Error("POOL_CONTRACT_ID is not configured");
  if (!cfg.DEMO_USER_SECRET || !cfg.DEMO_USER_PUBLIC) {
    throw new Error("demo borrower is not configured");
  }
  if (input.amount <= 0n) throw new Error("amount must be positive");

  const user = cfg.DEMO_USER_PUBLIC;
  const asset = input.asset ?? cfg.COLLATERAL_SAC_ID;
  const server = getServer();
  const source = await server.getAccount(user);
  const contract = new Contract(cfg.POOL_CONTRACT_ID);

  let op;
  switch (input.action) {
    case "deposit":
      op = contract.call(
        "deposit_collateral",
        nativeToScVal(user, { type: "address" }),
        nativeToScVal(asset, { type: "address" }),
        nativeToScVal(input.amount, { type: "i128" }),
      );
      break;
    case "borrow":
      op = contract.call(
        "borrow",
        nativeToScVal(user, { type: "address" }),
        nativeToScVal(input.amount, { type: "i128" }),
      );
      break;
    case "repay":
      op = contract.call(
        "repay",
        nativeToScVal(user, { type: "address" }),
        nativeToScVal(input.amount, { type: "i128" }),
      );
      break;
    case "withdraw":
      op = contract.call(
        "withdraw_collateral",
        nativeToScVal(user, { type: "address" }),
        nativeToScVal(input.amount, { type: "i128" }),
      );
      break;
  }

  const tx = new TransactionBuilder(source, {
    fee: "2000000",
    networkPassphrase: networkPassphrase(cfg.STELLAR_NETWORK),
  })
    .addOperation(op)
    .setTimeout(60)
    .build();

  const prepared = await server.prepareTransaction(tx);
  prepared.sign(Keypair.fromSecret(cfg.DEMO_USER_SECRET));
  const sent = await server.sendTransaction(prepared);
  if (sent.status !== "PENDING") throw new Error(`pool submission failed: ${sent.status}`);

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return { txHash: sent.hash, ledger: res.ledger };
    if (res.status === "FAILED") throw new Error(`pool transaction failed: ${sent.hash}`);
  }
  throw new Error(`pool transaction not confirmed: ${sent.hash}`);
}
