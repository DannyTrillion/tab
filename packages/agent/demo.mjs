#!/usr/bin/env node
// Agent budget demo, end to end on testnet with fresh keys and no setup (~4 minutes):
//   1. a merchant publishes "0.5 XLM per minute" for API access
//   2. an agent subscribes with a hard cap of 3 periods (1.5 XLM, ever)
//   3. the agent calls the API every 20 seconds; the API charges each new period itself
//   4. after the 3rd period the API answers 402 and the agent stops
import { Keypair } from "tab-client";
import { startApi } from "./api.mjs";
import { runAgent } from "./agent.mjs";
import { EXPLORER, XLM, client, fund, log, send, xlm } from "./lib.mjs";

const PERIODS = Number(process.env.PERIODS ?? 3);
const PORT = Number(process.env.PORT ?? 8787);

const merchant = Keypair.random();
const agent = Keypair.random();
log("setup", "funding a fresh merchant and agent with friendbot…");
await Promise.all([fund(merchant.publicKey()), fund(agent.publicKey())]);

const { result: planId, hash } = await send(
  await client(merchant).create_plan({
    merchant: merchant.publicKey(),
    token: XLM,
    amount: 5_000_000n,
    period: 60n,
    trial: 0n,
    name: "Agent demo: API access",
  }),
);
log("setup", `merchant published plan #${planId} (0.5 XLM / minute): ${EXPLORER}/tx/${hash}`);

const server = await startApi({ keypair: merchant, planId, port: PORT });
log("setup", `paid API listening on http://localhost:${PORT}/fact`);

const r = await runAgent({ keypair: agent, planId, periods: PERIODS, apiUrl: `http://localhost:${PORT}` });
server.close();

console.log();
log("result", `${r.calls} paid calls over ${r.periods} periods`);
log("result", `agent paid ${xlm(r.paid)}; its cap was ${xlm(r.cap)}`);
log("result", r.paid <= r.cap ? "✅ spend stayed within the cap the agent set" : "❌ spent more than the cap");
log("result", `Tab contract: ${EXPLORER}/contract/${client(agent).options.contractId}`);
process.exit(r.paid <= r.cap ? 0 : 1);
