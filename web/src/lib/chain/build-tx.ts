import {
  Address,
  Contract,
  nativeToScVal,
  scValToNative,
  StrKey,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";
import { getServer, networkPassphrase } from "./rpc";
import { readConfig } from "./registry";

export const DISPUTE_BOND = 1_000_000_000n; // 100 tUSDC

export function assertValidAddress(address: string): void {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error("invalid Stellar public key");
  }
}

async function buildUnsigned(
  sourceAddress: string,
  contractId: string,
  method: string,
  args: xdr.ScVal[],
): Promise<string> {
  const cfg = getConfig();
  const server = getServer();
  let source;
  try {
    source = await server.getAccount(sourceAddress);
  } catch {
    throw new Error(
      "this account is not funded on Stellar testnet yet — fund it with testnet XLM first",
    );
  }
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(source, {
    fee: "2000000",
    networkPassphrase: networkPassphrase(cfg.STELLAR_NETWORK),
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  return prepared.toXDR();
}

export async function buildDisputeTx(input: {
  address: string;
  attestationId: bigint;
  evidenceHashHex: string;
}): Promise<{ xdr: string; bond: bigint }> {
  assertValidAddress(input.address);
  const cfg = getConfig();
  if (!cfg.REGISTRY_CONTRACT_ID) throw new Error("registry is not configured");

  const chainConfig = await readConfig().catch(() => null);
  const minStake = chainConfig?.minStake ?? bufferMinStake();
  const bond = DISPUTE_BOND > minStake ? DISPUTE_BOND : minStake;

  const xdr = await buildUnsigned(input.address, cfg.REGISTRY_CONTRACT_ID, "dispute", [
    nativeToScVal(input.address, { type: "address" }),
    nativeToScVal(input.attestationId, { type: "u64" }),
    nativeToScVal(bond, { type: "i128" }),
    nativeToScVal(Buffer.from(input.evidenceHashHex, "hex"), { type: "bytes" }),
  ]);
  return { xdr, bond };
}

function bufferMinStake(): bigint {
  return 500_000_000n;
}

export type PoolAction = "deposit" | "borrow" | "repay" | "withdraw";

export const POOL_METHODS: Record<PoolAction, string> = {
  deposit: "deposit_collateral",
  borrow: "borrow",
  repay: "repay",
  withdraw: "withdraw_collateral",
};

export async function buildPoolTx(input: {
  address: string;
  action: PoolAction;
  amount: bigint;
  asset?: string;
}): Promise<string> {
  assertValidAddress(input.address);
  const cfg = getConfig();
  if (!cfg.POOL_CONTRACT_ID) throw new Error("pool is not configured");
  if (input.amount <= 0n) throw new Error("amount must be positive");

  const user = nativeToScVal(input.address, { type: "address" });
  const amount = nativeToScVal(input.amount, { type: "i128" });

  switch (input.action) {
    case "deposit": {
      const asset = input.asset ?? cfg.COLLATERAL_SAC_ID;
      if (!asset) throw new Error("collateral asset is not configured");
      return buildUnsigned(input.address, cfg.POOL_CONTRACT_ID, "deposit_collateral", [
        user,
        nativeToScVal(asset, { type: "address" }),
        amount,
      ]);
    }
    case "borrow":
      return buildUnsigned(input.address, cfg.POOL_CONTRACT_ID, "borrow", [user, amount]);
    case "repay":
      return buildUnsigned(input.address, cfg.POOL_CONTRACT_ID, "repay", [user, amount]);
    case "withdraw":
      return buildUnsigned(input.address, cfg.POOL_CONTRACT_ID, "withdraw_collateral", [
        user,
        amount,
      ]);
  }
}

export type ValidatedInvoke = {
  contractId: string;
  functionName: string;
  args: unknown[];
  source: string;
};

/**
 * Verifies that a signed transaction is exactly the invoke the client claims it is:
 * correct source account, correct contract, correct function. Prevents the submit
 * endpoint from being used as a blind relayer for unrelated transactions.
 */
export function validateInvokeXdr(
  signedXdr: string,
  expected: { source: string; contractId: string; functionName: string },
): ValidatedInvoke {
  const cfg = getConfig();
  let tx: Transaction;
  try {
    tx = new Transaction(signedXdr, networkPassphrase(cfg.STELLAR_NETWORK));
  } catch {
    throw new Error("could not parse the signed transaction");
  }
  if (tx.source !== expected.source) {
    throw new Error("transaction source does not match the connected wallet");
  }
  if (tx.operations.length !== 1) {
    throw new Error("expected exactly one operation");
  }

  let contractId: string;
  let functionName: string;
  let args: unknown[];
  try {
    const parsed = tx.operations[0] as unknown as {
      func?: {
        invokeContract?: {
          contractAddress: { contractId: { value: Uint8Array } };
          functionName: { bytes: Uint8Array };
          args: xdr.ScVal[];
        };
      };
    };
    const invoke = parsed.func?.invokeContract;
    if (!invoke) throw new Error("no invoke contract payload");
    contractId = StrKey.encodeContract(invoke.contractAddress.contractId.value);
    functionName = new TextDecoder().decode(invoke.functionName.bytes);
    args = invoke.args.map((a) => scValToNative(a));
  } catch {
    throw new Error("expected a contract invocation");
  }
  if (contractId !== expected.contractId) {
    throw new Error("transaction targets the wrong contract");
  }
  if (functionName !== expected.functionName) {
    throw new Error("transaction calls the wrong function");
  }
  return { contractId, functionName, args, source: tx.source };
}

export function addressFromNative(value: unknown): string {
  if (value instanceof Address) return value.toString();
  if (typeof value === "string") return value;
  throw new Error("unexpected address argument");
}

export function bytesToHex(value: unknown): string {
  if (value instanceof Uint8Array) {
    return Array.from(value)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return String(value);
}
