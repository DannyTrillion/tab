// Tab gate: lets an API serve only callers who hold a paid-up Tab subscription to one plan.
//
// The caller sends three headers:
//   x-tab-sub   the subscription id
//   x-tab-time  unix seconds when the request was signed
//   x-tab-sig   base64 ed25519 signature of `tab:<sub>:<time>` by the subscriber's key
//
// The gate checks the signature against the subscriber stored on chain, so a stolen sub id is
// useless without the key. If the current period hasn't been paid yet, the gate calls the
// contract's permissionless `collect` and only serves once that succeeds. The contract enforces
// the cap, so a caller can never be charged more than price × cap, however many requests it sends.
import { Keypair } from "tab-client";

export const HEADER = { sub: "x-tab-sub", time: "x-tab-time", sig: "x-tab-sig" };
const ACTIVE = 0;
const COMPLETED = 2;
const MAX_SKEW = 60; // seconds a signed request stays valid

/** The message a caller signs. */
export const message = (subId, time) => `tab:${subId}:${time}`;

/** Headers for a request, signed with the subscriber's keypair. */
export function sign(keypair, subId, time = Math.floor(Date.now() / 1000)) {
  const sig = Buffer.from(keypair.sign(Buffer.from(message(subId, time)))).toString("base64");
  return { [HEADER.sub]: String(subId), [HEADER.time]: String(time), [HEADER.sig]: sig };
}

/**
 * Decide whether a request may be served.
 * @param {object} o
 * @param {Record<string,string|undefined>} o.headers lower-cased request headers
 * @param {bigint} o.planId the plan this API sells
 * @param {(id: bigint) => Promise<object>} o.loadSub reads a subscription from the contract
 * @param {(id: bigint) => Promise<void>} o.collect submits `collect` for a subscription
 * @param {number} [o.now] unix seconds
 * @returns {Promise<{ok: true, sub: object, charged: boolean} | {ok: false, status: number, reason: string}>}
 */
export async function check({ headers, planId, loadSub, collect, now = Math.floor(Date.now() / 1000) }) {
  const subRaw = headers[HEADER.sub];
  const time = Number(headers[HEADER.time]);
  const sig = headers[HEADER.sig];
  if (!subRaw || !/^\d+$/.test(subRaw) || !sig || !Number.isFinite(time))
    return { ok: false, status: 402, reason: `Subscribe to plan #${planId} and sign the request.` };
  if (Math.abs(now - time) > MAX_SKEW) return { ok: false, status: 401, reason: "Signed request expired." };

  const subId = BigInt(subRaw);
  let sub;
  try {
    sub = await loadSub(subId);
  } catch {
    return { ok: false, status: 402, reason: `Tab #${subId} doesn't exist.` };
  }
  if (BigInt(sub.plan_id) !== BigInt(planId))
    return { ok: false, status: 403, reason: `Tab #${subId} is for another plan.` };

  let valid = false;
  try {
    valid = Keypair.fromPublicKey(sub.subscriber).verify(Buffer.from(message(subRaw, time)), Buffer.from(sig, "base64"));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, status: 401, reason: "Signature doesn't match the subscriber." };

  const paidThrough = Number(sub.next_due) > now;
  if (paidThrough && (sub.status === ACTIVE || sub.status === COMPLETED)) return { ok: true, sub, charged: false };
  if (sub.status !== ACTIVE)
    return { ok: false, status: 402, reason: sub.status === COMPLETED ? "Budget used up: the tab reached its cap." : "Tab cancelled." };

  // The current period is due: charge it before serving.
  try {
    await collect(subId);
    return { ok: true, sub: await loadSub(subId), charged: true };
  } catch (e) {
    const text = String(e?.message ?? e);
    // The chain clock can trail ours by a few seconds; NotDue means the period is still paid.
    if (/Error\(Contract, #9\)/.test(text)) return { ok: true, sub, charged: false };
    if (/Error\(Contract, #7\)/.test(text)) return { ok: false, status: 402, reason: "Plan paused by the merchant." };
    return { ok: false, status: 402, reason: "Payment for this period failed (balance or allowance)." };
  }
}
