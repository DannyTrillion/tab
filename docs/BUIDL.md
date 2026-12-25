![Tab: subscriptions that can't overcharge](https://raw.githubusercontent.com/DannyTrillion/tab/main/docs/marketing/banner.png)

**Tab lets you subscribe to something on Stellar without signing a blank cheque.** You pick a hard cap, say 6 payments of 12 XLM, and a Soroban contract lets the merchant collect one payment per period until the cap runs out. Then it stops.

🔗 **Live:** https://dannytrillion.github.io/tab/ · 💻 **Code:** https://github.com/DannyTrillion/tab · 🎬 **Demo:**

https://youtu.be/Hp9j7rRyc1M

📜 **Contract (testnet):** CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7 · [view on stellar.expert](https://stellar.expert/explorer/testnet/contract/CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7)

---

## The problem

On-chain subscriptions come in two bad shapes today. Either you sign every payment yourself, which isn't really a subscription, or you approve the merchant for an unlimited amount and trust them with your balance for as long as the approval lives.

Cards solved this decades ago with mandates and chargebacks. Stellar has nothing like it yet.

## What Tab does

A merchant publishes a plan: "12 XLM every month". You subscribe and choose how many payments it can ever take.

Subscribing calls the token's own `approve` for exactly `amount × cap`, with Tab as the only spender. Each charge is a `transfer_from` straight from your wallet to the merchant's. Tab never holds the money, and there's no admin key and no upgrade function, so nobody can change the rules after you've signed.

![The Tab landing page: subscriptions that can't overcharge](https://raw.githubusercontent.com/DannyTrillion/tab/main/docs/screenshots/overview.png)

---

## Five things a merchant can't do

| A merchant can't… | Because the contract… | Error |
|---|---|---|
| charge early | allows one charge per period, from `next_due` on | `NotDue` (#9) |
| charge past the cap | holds an allowance of exactly `amount × max_periods` and marks the tab `Completed` after the last payment | `NotActive` (#8) |
| back-bill missed periods | skips them: collecting 3½ months late charges **one** period | none needed |
| charge after you cancel | lets you cancel any time, and hands back the unused allowance in the same transaction | `NotActive` (#8) |
| charge on a paused plan | blocks new subscribers and every charge while a plan is paused | `PlanInactive` (#7) |

The cap holds twice. Tab refuses a seventh charge on a 6-payment tab; and if Tab had a bug, the token contract would still refuse it, because the allowance was never bigger than the cap.

Every charge goes through this ([`contracts/tab/src/lib.rs`](https://github.com/DannyTrillion/tab/blob/main/contracts/tab/src/lib.rs)):

```rust
pub fn collect(env: Env, sub_id: u64) -> i128 {
    let mut sub = load_sub(&env, sub_id);
    let mut plan = load_plan(&env, sub.plan_id);
    if sub.status != Status::Active {
        panic_with_error!(&env, Error::NotActive);
    }
    if !plan.active {
        panic_with_error!(&env, Error::PlanInactive);
    }
    let now = env.ledger().timestamp();
    if now < sub.next_due {
        panic_with_error!(&env, Error::NotDue);
    }
    charge(&env, &mut plan, &mut sub, now);
    // ...
}
```

Notice what's missing: a caller check. `collect` is permissionless. A merchant's server, a keeper bot or the customer can trigger a due charge, and the money can only ever go to that plan's merchant.

### Try to break it yourself

![The in-browser simulator of the contract's rules](https://raw.githubusercontent.com/DannyTrillion/tab/main/docs/screenshots/simulator.png)

The landing page runs the contract's rule set in your browser. Play the merchant. Charge twice in a row, skip three months and collect, charge after a cancel; you get the same answer the contract gives on chain.

---

## For the customer

![My tabs: what each subscription has taken and can still take](https://raw.githubusercontent.com/DannyTrillion/tab/main/docs/screenshots/my-tabs.png)

My tabs shows what every subscription has taken, the most it can still take, and a countdown to the next possible charge. Cancelling is one transaction.

## For the merchant

![The Merchant desk with plan composer and subscriber list](https://raw.githubusercontent.com/DannyTrillion/tab/main/docs/screenshots/merchant.png)

Publish a plan with one signature, share its checkout link (`#/app/pay/<plan>`), and collect when each period comes round, by hand or with auto-collect. That link is the whole integration. Merchants who'd rather not keep a tab open can run `packages/keeper`, which collects everything that's due.

---

## Agent budgets

An AI agent that pays for an API shouldn't hold an open-ended approval either. Give it a Tab with a short period and a cap, and you've given it a budget it physically can't exceed.

`packages/agent/gate.mjs` is a check any API can drop in. The agent signs a header with its Stellar key; the gate confirms on chain that the signer's tab is for this plan and paid up, calls `collect` itself when a new period comes due, and answers `402` once the cap is reached.

We ran it end to end on testnet with fresh keys. The agent subscribed with a budget of 3 periods at 0.5 XLM, made 8 paid calls, and on call 9 got back `402 Budget used up: the tab reached its cap.` It paid exactly 1.5 XLM:
[subscribe](https://stellar.expert/explorer/testnet/tx/bcab115c1245c1efaa4ddd431320d0d8259019dde5380d928dfd0f66da154f93) · [period 2](https://stellar.expert/explorer/testnet/tx/76a02b5fe84d35c6dc1ce00d042e9dcf289624c7af35942a5cba3d2194f90afa) · [period 3](https://stellar.expert/explorer/testnet/tx/be252cf7f2049ebc96dfbe7fcccf26c4484f09c25c9f4b44650912f516d8894e).

---

## Check it on testnet

| Step | Transaction |
|---|---|
| Merchant creates "Demo Pro" (5 XLM / 60s) | [3e3e4508…](https://stellar.expert/explorer/testnet/tx/3e3e45089b2779859f6e2939fe04b6ce4db83fb9e4bc8ebb8e1b233ade099834) |
| Customer subscribes, capped at 3; period 1 charged | [8e2c2603…](https://stellar.expert/explorer/testnet/tx/8e2c2603434cd80d0471dd3f59de4d41dbf4470040e3a41a246ace41e77ccf43) |
| Collect again right away | refused: `Error(Contract, #9)` NotDue |
| Merchant collects period 2 after 60s | [e74087fa…](https://stellar.expert/explorer/testnet/tx/e74087fa79afb27e12dcd76b9182d51f0395e95176d96b35b3fb1a75d86bf87c) |
| Customer cancels; allowance drops to 0 | [2ad02992…](https://stellar.expert/explorer/testnet/tx/2ad029929b292d80a9255af2290c0ddc2a839ec135ef6d04572a5b07d40bd1c0) |
| Subscribe from a real browser wallet (Albedo) | [77a41462…](https://stellar.expert/explorer/testnet/tx/77a414626a7a04c5350232abe958836060391dc7f290b907edde4c0ca39dc017) |

It works with stablecoins too. `scripts/demo-token.sh` issues a test dollar, TUSD, wrapped by its Stellar Asset Contract (the same interface USDC and EURC use), then runs a capped plan through the same deployed contract. The customer paid exactly 4.00 TUSD, the merchant got exactly 4.00 TUSD, and the third charge was refused.

Every step of `pnpm demo` prints its stellar.expert link, so you can run it yourself and get your own hashes.

---

## What went wrong along the way

**The signature that broke between simulation and submission.** Your wallet signs the nested `approve`, including its expiry ledger. Our first version computed that expiry from the current ledger, which moves while you're looking at the signing prompt, so the signed payload no longer matched and the network rejected it. The unit tests never saw this; they mock auth. Testnet did. Tab now rounds the expiry down to a whole day of ledgers, and a test pins it.

**A 160 XLM first call.** Extending storage to the maximum lifetime inside a user call made the first subscriber pay about 160 XLM in rent. Now storage is topped up to 30 days only when fewer than 15 remain, and the deployer prepays the rest. Measured fees: subscribe 0.45 XLM (including the first charge), collect about 0.001 XLM.

---

## How it's built

```
contracts/tab        Rust · soroban-sdk 30 · #![no_std]
                     6 user functions, typed errors, an event for every state change
packages/tab-client  TypeScript bindings generated from the deployed contract
web/                 React 19 · Vite · Tailwind v4 · Motion · WebGL
                     Stellar Wallets Kit, no backend: it reads the chain directly
packages/keeper      collects every due tab for a merchant
packages/agent       the Tab-gated API and the capped agent
```

17 contract tests, one of them a randomized run over 200 schedules checking that the merchant never gets more than price × cap, never two charges in a period, and nothing after a cancel. 28 web unit tests, 9 for the gate, a Playwright test that plays both sides against testnet, and CI that runs `cargo fmt --check` and `clippy -D warnings`.

## Not done yet

Albedo is the only browser wallet we've signed with by hand; xBull, Lobstr, Hana and Varial use the same Stellar Wallets Kit path but haven't each been tried. Passkey smart accounts with sponsored fees are next. And there's no audit, so this stays on testnet.

---

## Try it in a minute

1. Open **https://dannytrillion.github.io/tab/** and hit **Open app**. Two demo accounts are funded for you, so you don't need a wallet.
2. Switch to **Sell**. On the Merchant desk, pick the **Live demo** template (a one-minute period) and publish it.
3. Switch to **Subscribe**, open your plan from **Plans**, drag the cap down and subscribe. The first payment goes straight away.
4. Open **My tabs** and watch the countdown to the next charge.
5. When it hits zero, go back to **Sell** and collect period 2.
6. Cancel the tab and watch the unused allowance come back in the same transaction.

Or run it locally: `pnpm install && pnpm dev`. No keys, no env vars.

**Stack:** Rust · Soroban · TypeScript · React 19 · Vite · Tailwind v4 · Stellar Wallets Kit · GitHub Pages
**Built by:** [@DannyTrillion](https://github.com/DannyTrillion), solo
