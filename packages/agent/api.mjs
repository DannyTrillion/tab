#!/usr/bin/env node
// A paid API that only answers callers with a paid-up Tab subscription to its plan.
//
//   MERCHANT_SECRET=S... PLAN_ID=42 node api.mjs     # serve on :8787
//
// Any funded key can run it: `collect` is permissionless and pays the plan's merchant.
import { createServer } from "node:http";
import { Keypair } from "tab-client";
import { check } from "./gate.mjs";
import { EXPLORER, client, log, send } from "./lib.mjs";

const FACTS = [
  "Stellar ledgers close about every five seconds.",
  "A Soroban allowance has an expiry ledger, so approvals can't live forever.",
  "Tab never holds funds: each charge is a transfer_from straight to the merchant.",
  "collect() is permissionless, so this API charges you itself when a period comes due.",
  "Your agent's cap is enforced by the token contract, not by this server.",
];

export function startApi({ keypair, planId, port = 8787 }) {
  const tab = client(keypair);
  const loadSub = async (id) => (await tab.subscription({ sub_id: id })).result;
  const collect = async (id) => {
    const { hash } = await send(await tab.collect({ sub_id: id }));
    log("api", `collected tab #${id}: ${EXPLORER}/tx/${hash}`);
  };
  let served = 0;

  const server = createServer(async (req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.url !== "/fact") return reply(404, { error: "Try GET /fact" });
    const v = await check({ headers: req.headers, planId: BigInt(planId), loadSub, collect });
    if (!v.ok) {
      log("api", `${v.status} ${v.reason}`);
      return reply(v.status, { error: v.reason, plan: String(planId) });
    }
    served++;
    reply(200, {
      fact: FACTS[served % FACTS.length],
      tab: String(v.sub.id),
      paid: `${v.sub.periods_paid}/${v.sub.max_periods} periods`,
      charged_now: v.charged,
    });
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const secret = process.env.MERCHANT_SECRET;
  const planId = process.env.PLAN_ID;
  if (!secret || !planId) {
    console.error("Set MERCHANT_SECRET and PLAN_ID (or run `pnpm --filter tab-agent demo`).");
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 8787);
  await startApi({ keypair: Keypair.fromSecret(secret), planId, port });
  log("api", `serving plan #${planId} on http://localhost:${port}/fact`);
}
