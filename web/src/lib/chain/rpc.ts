import {
  Account,
  Contract,
  Horizon,
  Networks,
  rpc,
  Transaction,
  TransactionBuilder,
  xdr,
  scValToNative,
} from "@stellar/stellar-sdk";
import { getConfig } from "@/lib/config";

export function networkPassphrase(network: string): string {
  return network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET;
}

let server: rpc.Server | null = null;
let horizon: Horizon.Server | null = null;

export function getServer(): rpc.Server {
  if (!server) {
    server = new rpc.Server(getConfig().STELLAR_RPC_URL);
  }
  return server;
}

export function getHorizon(): Horizon.Server {
  if (!horizon) {
    horizon = new Horizon.Server(getConfig().HORIZON_URL);
  }
  return horizon;
}

export async function withRetry<T>(fn: () => Promise<T>, attempts = 3, baseMs = 400): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, baseMs * 2 ** i));
    }
  }
  throw last;
}

export async function simulateRead<T>(contractId: string, method: string, args: xdr.ScVal[]): Promise<T> {
  const cfg = getConfig();
  if (!cfg.UNDERWRITER_PUBLIC) throw new Error("UNDERWRITER_PUBLIC is not configured");
  if (!contractId) throw new Error("contract id is not configured");
  const s = getServer();
  const source = await withRetry(() => s.getAccount(cfg.UNDERWRITER_PUBLIC));
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(source, {
    fee: "100000",
    networkPassphrase: networkPassphrase(cfg.STELLAR_NETWORK),
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await withRetry(() => s.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(sim.error || "simulation failed");
  }
  const retval = sim.result?.retval;
  if (!retval) throw new Error("simulation returned no value");
  return scValToNative(retval) as T;
}

export async function submitSignedXdr(
  signedXdr: string,
): Promise<{ hash: string; ledger?: number; returnValue?: unknown }> {
  const cfg = getConfig();
  const s = getServer();
  const tx = new Transaction(signedXdr, networkPassphrase(cfg.STELLAR_NETWORK));
  const sent = await s.sendTransaction(tx);
  if (sent.status !== "PENDING") {
    throw new Error(`submission failed: ${sent.status}`);
  }
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await s.getTransaction(sent.hash);
    if (res.status === "SUCCESS") {
      return {
        hash: sent.hash,
        ledger: res.ledger,
        returnValue: res.returnValue ? scValToNative(res.returnValue) : undefined,
      };
    }
    if (res.status === "FAILED") throw new Error(`transaction failed: ${sent.hash}`);
  }
  throw new Error(`transaction not confirmed: ${sent.hash}`);
}
