import {
  Account,
  Contract,
  Keypair,
  nativeToScVal,
  Networks,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { validateInvokeXdr } from "./build-tx";

const SOURCE = Keypair.random().publicKey();
// a real, checksum-valid contract id (the deployed registry)
const CONTRACT = "CDAHNMGVPWDK6I3HQ6KNQDQEGNVJEWHAKZ62CQ2NLYJVKW3G2UKVDGYG";
const OTHER_CONTRACT = "CCPHEQ3SUGKDVEJHZ4MWROHSMIZD7F4QBNB5FAMYDKWJ2YB7TCI3EOHC";
const OTHER_SOURCE = Keypair.random().publicKey();

function buildTx(functionName: string, extraOp = false): string {
  const tx = new TransactionBuilder(new Account(SOURCE, "1"), {
    fee: "100",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      new Contract(CONTRACT).call(
        functionName,
        nativeToScVal(SOURCE, { type: "address" }),
        nativeToScVal(3n, { type: "u64" }),
        nativeToScVal(100n, { type: "i128" }),
        nativeToScVal(Buffer.alloc(32, 1), { type: "bytes" }),
      ),
    );
  if (extraOp) {
    tx.addOperation(
      new Contract(CONTRACT).call("borrow", nativeToScVal(SOURCE, { type: "address" })),
    );
  }
  return tx.setTimeout(60).build().toXDR();
}

describe("validateInvokeXdr", () => {
  it("accepts the expected dispute invocation", () => {
    const out = validateInvokeXdr(buildTx("dispute"), {
      source: SOURCE,
      contractId: CONTRACT,
      functionName: "dispute",
    });
    expect(out.functionName).toBe("dispute");
    expect(out.args).toHaveLength(4);
    expect(String(out.args[1])).toBe("3");
  });

  it("rejects the wrong function", () => {
    expect(() =>
      validateInvokeXdr(buildTx("borrow"), {
        source: SOURCE,
        contractId: CONTRACT,
        functionName: "dispute",
      }),
    ).toThrow(/wrong function/);
  });

  it("rejects the wrong contract", () => {
    expect(() =>
      validateInvokeXdr(buildTx("dispute"), {
        source: SOURCE,
        contractId: OTHER_CONTRACT,
        functionName: "dispute",
      }),
    ).toThrow(/wrong contract/);
  });

  it("rejects a different source account", () => {
    expect(() =>
      validateInvokeXdr(buildTx("dispute"), {
        source: OTHER_SOURCE,
        contractId: CONTRACT,
        functionName: "dispute",
      }),
    ).toThrow(/source/);
  });

  it("rejects multi-operation transactions", () => {
    expect(() =>
      validateInvokeXdr(buildTx("dispute", true), {
        source: SOURCE,
        contractId: CONTRACT,
        functionName: "dispute",
      }),
    ).toThrow(/exactly one operation/);
  });

  it("rejects garbage", () => {
    expect(() =>
      validateInvokeXdr("not-xdr", { source: SOURCE, contractId: CONTRACT, functionName: "dispute" }),
    ).toThrow(/could not parse/);
  });
});
