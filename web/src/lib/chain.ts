import {
  Account,
  Address,
  Client,
  Contract,
  Errors,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  type Plan,
  type Subscription,
  type xdr,
} from "tab-client";
import { FRIENDBOT, NETWORK_PASSPHRASE, RPC_URL, TAB_CONTRACT } from "./config";

export type { Plan, Subscription };

export const server = new rpc.Server(RPC_URL);

/** Signs a transaction XDR for the active account (demo key or browser wallet). */
export type Signer = {
  address: string;
  signTransaction: (xdr: string, opts?: { networkPassphrase?: string }) => Promise<{ signedTxXdr: string; signerAddress?: string }>;
};

const reader = new Client({ contractId: TAB_CONTRACT, networkPassphrase: NETWORK_PASSPHRASE, rpcUrl: RPC_URL });

function writer(signer: Signer) {
  return new Client({
    contractId: TAB_CONTRACT,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: signer.address,
    signTransaction: signer.signTransaction,
  });
}

// ---------------------------------------------------------------- errors

const MESSAGES: Record<number, string> = {
  1: "That plan doesn't exist.",
  2: "That subscription doesn't exist.",
  3: "The amount must be more than zero.",
  4: "The period must be at least one minute.",
  5: "Pick between 1 and 520 payments.",
  6: "The plan name is too long (64 bytes max).",
  7: "This plan is paused by its merchant.",
  8: "This subscription is no longer active.",
  9: "Not due yet: Tab allows one charge per period.",
  10: "Only the subscriber or the merchant can do that.",
  11: "That amount is too large.",
  12: "A merchant can't subscribe to their own plan. Switch to the customer account.",
  13: "This account has reached the 200-entry limit.",
};

/** Turn an SDK / host error into one sentence a person can act on. */
export function explain(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const code = text.match(/Error\(Contract, #(\d+)\)/);
  if (code) return MESSAGES[Number(code[1])] ?? `Contract error #${code[1]}`;
  if (/resulting balance is not within the allowed range|balance is not sufficient|insufficient/i.test(text))
    return "Not enough funds in the paying account.";
  if (/Account not found|does not exist/i.test(text)) return "This account isn't funded on testnet yet.";
  if (/reject|denied|declined|cancel/i.test(text)) return "Signature request was declined.";
  return text.split("\n")[0].slice(0, 200);
}
void Errors;

// ---------------------------------------------------------------- writes

export type TxResult<T> = { value: T; hash?: string };

async function send<T>(tx: { signAndSend: () => Promise<{ result: T; sendTransactionResponse?: { hash: string } }> }): Promise<TxResult<T>> {
  const sent = await tx.signAndSend();
  return { value: sent.result, hash: sent.sendTransactionResponse?.hash };
}

export const tab = {
  async createPlan(s: Signer, p: { token: string; amount: bigint; period: number; trial: number; name: string }) {
    const tx = await writer(s).create_plan({
      merchant: s.address,
      token: p.token,
      amount: p.amount,
      period: BigInt(p.period),
      trial: BigInt(p.trial),
      name: p.name,
    });
    return send(tx);
  },
  async setPlanActive(s: Signer, planId: bigint, active: boolean) {
    return send(await writer(s).set_plan_active({ plan_id: planId, active }));
  },
  async subscribe(s: Signer, planId: bigint, maxPeriods: number) {
    return send(await writer(s).subscribe({ subscriber: s.address, plan_id: planId, max_periods: maxPeriods }));
  },
  async cancel(s: Signer, subId: bigint) {
    return send(await writer(s).cancel({ caller: s.address, sub_id: subId }));
  },
  async collect(s: Signer, subId: bigint) {
    return send(await writer(s).collect({ sub_id: subId }));
  },
  async renew(s: Signer, subId: bigint) {
    return send(await writer(s).renew_allowance({ sub_id: subId }));
  },

  // ------------------------------------------------------------- reads
  async plan(id: bigint): Promise<Plan> {
    return (await reader.plan({ plan_id: id })).result;
  },
  async subscription(id: bigint): Promise<Subscription> {
    return (await reader.subscription({ sub_id: id })).result;
  },
  async counts(): Promise<{ plans: number; subs: number }> {
    const [p, s] = await Promise.all([reader.plan_count(), reader.sub_count()]);
    return { plans: Number(p.result), subs: Number(s.result) };
  },
  async plansOf(merchant: string): Promise<bigint[]> {
    return (await reader.plans_of({ merchant })).result;
  },
  async subsOf(subscriber: string): Promise<bigint[]> {
    return (await reader.subs_of({ subscriber })).result;
  },
  async allPlans(limit = 60): Promise<Plan[]> {
    const { plans } = await tab.counts();
    const ids = Array.from({ length: Math.min(plans, limit) }, (_, i) => BigInt(plans - i));
    return Promise.all(ids.map((id) => tab.plan(id)));
  },
  /** Recent subscriptions (newest first). Fine at demo scale; an indexer would replace this. */
  async recentSubs(limit = 100): Promise<Subscription[]> {
    const { subs } = await tab.counts();
    const ids = Array.from({ length: Math.min(subs, limit) }, (_, i) => BigInt(subs - i));
    return Promise.all(ids.map((id) => tab.subscription(id)));
  },
};

// ---------------------------------------------------------------- token + accounts

/** Read-only call to any contract (used for SEP-41 token balance / allowance). */
async function view(contractId: string, method: string, args: xdr.ScVal[]): Promise<unknown> {
  const source = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return sim.result ? scValToNative(sim.result.retval) : undefined;
}

const addr = (a: string) => nativeToScVal(Address.fromString(a), { type: "address" });

export async function balance(token: string, owner: string): Promise<bigint> {
  try {
    return BigInt((await view(token, "balance", [addr(owner)])) as bigint);
  } catch {
    return 0n;
  }
}

export async function allowance(token: string, owner: string): Promise<bigint> {
  try {
    return BigInt((await view(token, "allowance", [addr(owner), addr(TAB_CONTRACT)])) as bigint);
  } catch {
    return 0n;
  }
}

export async function isFunded(address: string): Promise<boolean> {
  try {
    await server.getAccount(address);
    return true;
  } catch {
    return false;
  }
}

const funding = new Map<string, Promise<void>>();

/** Fund a new account with friendbot. Concurrent calls share one request, and funded accounts are skipped. */
export function fund(address: string): Promise<void> {
  const running = funding.get(address);
  if (running) return running;
  const p = (async () => {
    if (await isFunded(address)) return;
    const r = await fetch(`${FRIENDBOT}?addr=${encodeURIComponent(address)}`);
    if (!r.ok && !(await isFunded(address))) throw new Error("Friendbot couldn't fund this account. Try again in a minute.");
  })().finally(() => funding.delete(address));
  funding.set(address, p);
  return p;
}

export type FaucetResult = { via: "friendbot" | "top-up"; hash?: string };

/**
 * 10,000 testnet XLM for any account, every time. Friendbot creates new accounts but refuses
 * ones that already exist, so for those we let friendbot fund a throwaway account and merge it
 * into the target in one transaction. Testnet only.
 */
export async function faucet(address: string, onStep?: (step: string) => void): Promise<FaucetResult> {
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error("That isn't a Stellar account address (it starts with G).");
  if (!(await isFunded(address))) {
    onStep?.("Asking friendbot…");
    await fund(address);
    return { via: "friendbot" };
  }
  const temp = Keypair.random();
  onStep?.("Asking friendbot…");
  await fund(temp.publicKey());
  onStep?.("Sending it to your account…");
  const source = await server.getAccount(temp.publicKey());
  const tx = new TransactionBuilder(source, { fee: "10000", networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.accountMerge({ destination: address }))
    .setTimeout(60)
    .build();
  tx.sign(temp);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("The network refused the transfer. Try again in a moment.");
  const done = await server.pollTransaction(sent.hash, { attempts: 20 });
  if (done.status !== "SUCCESS") throw new Error("The transfer didn't go through. Try again in a moment.");
  return { via: "top-up", hash: sent.hash };
}

/** Every Tab contract event in the last ~24h, newest first. */
export type TabEvent =
  | { kind: "charged"; subId: bigint; planId: bigint; amount: bigint; period: number; ledger: number; at: number; tx: string }
  | { kind: "subscribed"; subId: bigint; planId: bigint; subscriber: string; maxPeriods: number; ledger: number; at: number; tx: string }
  | { kind: "plan_created"; planId: bigint; merchant: string; token: string; amount: bigint; period: number; ledger: number; at: number; tx: string }
  | { kind: "cancelled"; subId: bigint; by: string; ledger: number; at: number; tx: string }
  | { kind: "plan_updated"; planId: bigint; active: boolean; ledger: number; at: number; tx: string };

export type ChargeEvent = Extract<TabEvent, { kind: "charged" }>;

async function scanEvents(): Promise<rpc.Api.EventResponse[]> {
  const latest = await server.getLatestLedger();
  const filters: rpc.Api.EventFilter[] = [{ type: "contract", contractIds: [TAB_CONTRACT] }];
  // RPC scans a bounded ledger range per request, so walk the last ~24h page by page.
  const events: rpc.Api.EventResponse[] = [];
  let page = await server.getEvents({ startLedger: Math.max(latest.sequence - 17_280, 1), filters, limit: 500 });
  for (let i = 0; i < 6; i++) {
    events.push(...page.events);
    const last = page.events.at(-1)?.ledger ?? 0;
    if (!page.cursor || last >= latest.sequence || page.latestLedger <= last) break;
    const next = await server.getEvents({ cursor: page.cursor, filters, limit: 500 });
    if (next.cursor === page.cursor) break;
    page = next;
  }
  return events;
}

function decode(ev: rpc.Api.EventResponse): TabEvent | null {
  const n = (v: xdr.ScVal) => scValToNative(v) as unknown;
  const base = { ledger: ev.ledger, at: Date.parse(ev.ledgerClosedAt) / 1000, tx: ev.txHash };
  const kind = String(n(ev.topic[0]));
  const v = n(ev.value) as Record<string, unknown> | boolean | string;
  try {
    switch (kind) {
      case "charged": {
        const d = v as { amount: bigint; period: number };
        return { kind, subId: BigInt(n(ev.topic[1]) as bigint), planId: BigInt(n(ev.topic[2]) as bigint), amount: BigInt(d.amount), period: Number(d.period), ...base };
      }
      case "subscribed": {
        const d = v as { subscriber: string; max_periods: number };
        return { kind, subId: BigInt(n(ev.topic[1]) as bigint), planId: BigInt(n(ev.topic[2]) as bigint), subscriber: d.subscriber, maxPeriods: Number(d.max_periods), ...base };
      }
      case "plan_created": {
        const d = v as { token: string; amount: bigint; period: bigint };
        return { kind, planId: BigInt(n(ev.topic[1]) as bigint), merchant: String(n(ev.topic[2])), token: d.token, amount: BigInt(d.amount), period: Number(d.period), ...base };
      }
      case "cancelled":
        return { kind, subId: BigInt(n(ev.topic[1]) as bigint), by: String(v), ...base };
      case "plan_updated":
        return { kind, planId: BigInt(n(ev.topic[1]) as bigint), active: Boolean(v), ...base };
    }
  } catch {
    /* unknown shape: skip */
  }
  return null;
}

export async function recentEvents(limit = 60): Promise<TabEvent[]> {
  const raw = await scanEvents();
  return raw
    .map(decode)
    .filter((e): e is TabEvent => e !== null)
    .reverse()
    .slice(0, limit);
}

export async function recentCharges(limit = 30): Promise<ChargeEvent[]> {
  return (await recentEvents(500)).filter((e): e is ChargeEvent => e.kind === "charged").slice(0, limit);
}

export async function latestLedger(): Promise<{ sequence: number; closedAt: number }> {
  const l = await server.getLatestLedger();
  const closedAt = Number((l as unknown as { closeTime?: string }).closeTime ?? 0);
  return { sequence: l.sequence, closedAt: closedAt || Date.now() / 1000 };
}
