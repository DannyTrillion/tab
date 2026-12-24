#!/usr/bin/env node
// An agent that pays for an API with a Tab: one subscription with a hard cap, then plain requests.
// It never holds an open-ended approval. When the cap is reached the API answers 402 and the
// agent stops; the contract guarantees it can't be charged more.
//
//   AGENT_SECRET=S... PLAN_ID=42 API_URL=http://localhost:8787 node agent.mjs
import { Keypair } from "tab-client";
import { sign } from "./gate.mjs";
import { EXPLORER, client, log, send, xlm } from "./lib.mjs";

export async function runAgent({ keypair, planId, periods, apiUrl, everyMs = 20_000, maxCalls = 40 }) {
  const tab = client(keypair);
  const plan = (await tab.plan({ plan_id: BigInt(planId) })).result;
  log("agent", `budget: ${periods} × ${xlm(plan.amount)} = ${xlm(plan.amount * BigInt(periods))} max, on plan #${planId} "${plan.name}"`);

  const { result: subId, hash } = await send(await tab.subscribe({ subscriber: keypair.publicKey(), plan_id: BigInt(planId), max_periods: periods }));
  log("agent", `subscribed as tab #${subId} (period 1 paid): ${EXPLORER}/tx/${hash}`);

  let ok = 0;
  for (let i = 1; i <= maxCalls; i++) {
    const r = await fetch(`${apiUrl}/fact`, { headers: sign(keypair, subId) });
    const body = await r.json();
    if (r.status === 200) {
      ok++;
      log("agent", `call ${i}: 200 (${body.paid}${body.charged_now ? ", new period charged" : ""}) "${body.fact}"`);
    } else {
      log("agent", `call ${i}: ${r.status} ${body.error}`);
      if (r.status === 402) break;
    }
    await new Promise((res) => setTimeout(res, everyMs));
  }

  const sub = (await tab.subscription({ sub_id: subId })).result;
  return { subId, calls: ok, paid: sub.total_paid, cap: plan.amount * BigInt(periods), periods: sub.periods_paid };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { AGENT_SECRET, PLAN_ID, API_URL = "http://localhost:8787", PERIODS = "3" } = process.env;
  if (!AGENT_SECRET || !PLAN_ID) {
    console.error("Set AGENT_SECRET and PLAN_ID (or run `pnpm --filter tab-agent demo`).");
    process.exit(1);
  }
  const r = await runAgent({ keypair: Keypair.fromSecret(AGENT_SECRET), planId: PLAN_ID, periods: Number(PERIODS), apiUrl: API_URL });
  log("agent", `done: ${r.calls} calls, paid ${xlm(r.paid)} of a ${xlm(r.cap)} cap`);
}
