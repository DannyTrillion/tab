// Shared setup: a typed Tab client signed by a given keypair, and friendbot funding.
import { Client, contract, networks } from "tab-client";

export const RPC_URL = process.env.RPC_URL ?? "https://soroban-testnet.stellar.org";
export const { networkPassphrase } = networks.testnet;
export const CONTRACT = process.env.TAB_CONTRACT ?? networks.testnet.contractId;
export const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const EXPLORER = "https://stellar.expert/explorer/testnet";

export function client(kp) {
  return new Client({
    contractId: CONTRACT,
    networkPassphrase,
    rpcUrl: RPC_URL,
    publicKey: kp.publicKey(),
    ...contract.basicNodeSigner(kp, networkPassphrase),
  });
}

/** Sign and submit an assembled transaction; returns { result, hash }. */
export async function send(tx) {
  const sent = await tx.signAndSend();
  return { result: sent.result, hash: sent.sendTransactionResponse?.hash };
}

export async function fund(address) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${address}`);
  if (!r.ok && r.status !== 400) throw new Error(`friendbot failed: ${r.status}`);
}

export const xlm = (raw) => `${(Number(raw) / 1e7).toLocaleString(undefined, { maximumFractionDigits: 2 })} XLM`;
export const log = (who, ...a) => console.log(new Date().toISOString().slice(11, 19), who.padEnd(6), ...a);
