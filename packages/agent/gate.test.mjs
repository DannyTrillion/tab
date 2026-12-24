// Unit tests for the gate's decisions, with the chain stubbed out. Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "tab-client";
import { check, sign } from "./gate.mjs";

const now = 1_800_000_000;
const kp = Keypair.random();
const base = { id: 7n, plan_id: 3n, subscriber: kp.publicKey(), status: 0, next_due: BigInt(now + 30), periods_paid: 1, max_periods: 3 };
const run = (sub, headers = sign(kp, 7n, now), collect = async () => {}) =>
  check({ headers, planId: 3n, now, loadSub: async () => sub, collect });

test("serves a signed request inside a paid period without charging", async () => {
  const v = await run(base);
  assert.equal(v.ok, true);
  assert.equal(v.charged, false);
});

test("asks for payment when no headers are sent", async () => {
  const v = await run(base, {});
  assert.deepEqual([v.ok, v.status], [false, 402]);
});

test("rejects a signature from another key", async () => {
  const v = await run(base, sign(Keypair.random(), 7n, now));
  assert.deepEqual([v.ok, v.status], [false, 401]);
});

test("rejects an old signed request (replay window)", async () => {
  const v = await run(base, sign(kp, 7n, now - 120));
  assert.deepEqual([v.ok, v.status], [false, 401]);
});

test("rejects a tab for another plan", async () => {
  const v = await run({ ...base, plan_id: 4n });
  assert.deepEqual([v.ok, v.status], [false, 403]);
});

test("charges a due period before serving", async () => {
  let collected = 0;
  const v = await run({ ...base, next_due: BigInt(now - 1) }, sign(kp, 7n, now), async () => void collected++);
  assert.equal(v.ok, true);
  assert.equal(v.charged, true);
  assert.equal(collected, 1);
});

test("refuses when the due charge fails", async () => {
  const v = await run({ ...base, next_due: BigInt(now - 1) }, sign(kp, 7n, now), async () => {
    throw new Error("HostError: Error(Contract, #10) balance");
  });
  assert.deepEqual([v.ok, v.status], [false, 402]);
});

test("keeps serving a completed tab until its last paid period ends, then stops", async () => {
  const done = { ...base, status: 2, periods_paid: 3 };
  assert.equal((await run(done)).ok, true);
  const v = await run({ ...done, next_due: BigInt(now - 1) });
  assert.deepEqual([v.ok, v.status], [false, 402]);
  assert.match(v.reason, /cap/);
});

test("stops serving a cancelled tab right away", async () => {
  const v = await run({ ...base, status: 1 });
  assert.deepEqual([v.ok, v.status], [false, 402]);
});
