#!/usr/bin/env node
// Tab keeper: collects every due subscription on a merchant's plans.
//
//   MERCHANT_SECRET=S... pnpm --filter tab-keeper start          # loop every 15s
//   MERCHANT_SECRET=S... ONCE=1 pnpm --filter tab-keeper start   # one pass (cron)
//
// `collect` is permissionless and the contract enforces every rule, so the keeper key
// only pays fees. Here the merchant key is used for simplicity; any funded key works.
import { Client, Keypair, contract, networks } from "tab-client";

const RPC_URL = process.env.RPC_URL ?? "https://soroban-testnet.stellar.org";
const INTERVAL = Number(process.env.INTERVAL_MS ?? 15_000);
const secret = process.env.MERCHANT_SECRET;
if (!secret) {
  console.error("Set MERCHANT_SECRET (e.g. `stellar keys show tab-merchant`).");
  process.exit(1);
}
const kp = Keypair.fromSecret(secret);
const merchant = process.env.MERCHANT ?? kp.publicKey();
const { networkPassphrase, contractId } = networks.testnet;
const tab = new Client({
  contractId: process.env.TAB_CONTRACT ?? contractId,
  networkPassphrase,
  rpcUrl: RPC_URL,
  publicKey: kp.publicKey(),
  ...contract.basicNodeSigner(kp, networkPassphrase),
});

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
let scanned = 0n; // subscriptions already looked at
const watch = new Set(); // active subscriptions on our plans

async function pass() {
  const myPlans = new Set((await tab.plans_of({ merchant })).result.map(String));
  const total = (await tab.sub_count()).result;
  for (let id = scanned + 1n; id <= total; id++) {
    const sub = (await tab.subscription({ sub_id: id })).result;
    if (myPlans.has(String(sub.plan_id)) && sub.status === 0) watch.add(id);
  }
  scanned = total;

  let collected = 0;
  for (const id of [...watch]) {
    const sub = (await tab.subscription({ sub_id: id })).result;
    if (sub.status !== 0) {
      watch.delete(id);
      continue;
    }
    if (!(await tab.is_due({ sub_id: id })).result) continue;
    try {
      const tx = await tab.collect({ sub_id: id });
      const sent = await tx.signAndSend();
      collected++;
      log(`collected tab #${id} (period ${sub.periods_paid + 1}/${sub.max_periods}) tx ${sent.sendTransactionResponse?.hash}`);
    } catch (e) {
      log(`tab #${id} not collected: ${String(e.message ?? e).split("\n")[0]}`);
    }
  }
  log(`pass done: ${myPlans.size} plans, ${watch.size} active tabs, ${collected} collected`);
}

log(`keeper for ${merchant} on ${tab.options.contractId}`);
do {
  try {
    await pass();
  } catch (e) {
    log("pass failed:", e.message ?? e);
  }
  if (process.env.ONCE) break;
  await new Promise((r) => setTimeout(r, INTERVAL));
} while (true);
