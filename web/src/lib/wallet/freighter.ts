"use client";

import { Networks } from "@stellar/stellar-sdk";

type FreighterModule = typeof import("@stellar/freighter-api");

let cached: FreighterModule | null = null;

async function load(): Promise<FreighterModule> {
  if (!cached) {
    cached = (await import("@stellar/freighter-api")) as FreighterModule;
  }
  return cached;
}

function friendly(error: unknown): Error {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message ?? "")
      : "";
  if (/user.*reject|declined|denied/i.test(message)) {
    return new Error("the wallet request was declined");
  }
  return new Error(message || "wallet request failed");
}

export async function connectWallet(): Promise<string> {
  const freighter = await load();
  const connected = await freighter.isConnected();
  if (connected.error) throw friendly(connected.error);
  if (!connected.isConnected) {
    throw new Error("install the Freighter wallet extension, then connect again");
  }
  const network = await freighter.getNetworkDetails();
  if (network.error) throw friendly(network.error);
  if (network.networkPassphrase !== Networks.TESTNET) {
    throw new Error(`switch Freighter to Stellar Testnet (currently ${network.network || "another network"})`);
  }
  const access = await freighter.requestAccess();
  if (access.error) throw friendly(access.error);
  return access.address;
}

export async function signWithWallet(unsignedXdr: string, address: string): Promise<string> {
  const freighter = await load();
  const res = await freighter.signTransaction(unsignedXdr, {
    networkPassphrase: Networks.TESTNET,
    address,
  });
  if (res.error) throw friendly(res.error);
  if (!res.signedTxXdr) throw new Error("the wallet returned no signed transaction");
  return res.signedTxXdr;
}
