# Tab

**Recurring payments with a ceiling, on Stellar.**

Cards have subscriptions. On-chain, you either sign every payment yourself or approve a merchant for an unlimited amount. Tab is the middle ground. A merchant can pull **one payment per period, up to a cap the customer picks**, and a Soroban contract enforces every rule. The customer can cancel in one tap.

![Tab overview](docs/screenshots/overview.png)

| | |
|---|---|
| Contract (testnet) | [`CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7`](https://stellar.expert/explorer/testnet/contract/CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7) |
| Network | Stellar testnet, Protocol 30 · soroban-sdk 30.0.0 · Stellar CLI 30.0.1 · JS SDK 17 |
| Live app | [dannytrillion.github.io/tab](https://dannytrillion.github.io/tab/) (testnet), or run it locally with `pnpm install && pnpm dev` (see [How to run](#how-to-run)) |
| Demo video | *optional, link here* |

## Who it's for

- **Merchants** (SaaS, newsletters, memberships, payroll tools) who want card-style recurring revenue in stablecoins without asking customers to sign every month.
- **Customers** who want to subscribe without handing anyone an unlimited approval.
- **People running AI agents** who want to give an agent a fixed budget for a paid API, such as 5 USDC a day for 30 days. That's a plan with a one-day period.

## The rules

A merchant publishes a plan ("`amount` of `token` every `period`"). A customer subscribes with a hard limit of `max_periods` payments. After that:

| A merchant can't… | Because the contract… | Error |
|---|---|---|
| charge early | allows one charge per period, from `next_due` on | `NotDue` (#9) |
| charge past the cap | gets an allowance of exactly `amount × max_periods` and marks the tab `Completed` after the last payment | `NotActive` (#8) |
| back-bill missed periods | skips them: collecting 3½ months late charges **one** period, and the next one falls due at month 5 | — |
| charge after a cancel | lets the customer or the merchant cancel; a customer cancel also hands back the unused allowance in the same transaction | `NotActive` (#8) |
| charge while paused | lets the merchant pause a plan, which blocks new subscribers and all charges | `PlanInactive` (#7) |

`collect()` is **permissionless**: a merchant server, a keeper bot or the customer can call it. Money only ever moves from the customer to that plan's merchant, and only when the rules allow it. Tab holds no funds and has no admin key.

## What's in the repo

```
contracts/tab/        Soroban contract (Rust) + 15 unit tests
packages/tab-client/  Typed TypeScript client, generated from the deployed contract
packages/keeper/      Node service a merchant runs to collect due payments
web/                  React 19 + Vite + Tailwind v4 app (no backend; reads the chain directly)
web/e2e/flow.mjs      Browser end-to-end test that plays both sides against testnet
scripts/              setup.sh, demo.sh (CLI end-to-end), deploy.sh (your own copy)
```

### Contract interface

| Function | Who signs | What it does |
|---|---|---|
| `create_plan(merchant, token, amount, period, trial, name) -> u64` | merchant | Publish a plan. Any SEP-41 token. `period` ≥ 60s; `trial` delays the first charge. |
| `set_plan_active(plan_id, active)` | merchant | Pause or resume. |
| `subscribe(subscriber, plan_id, max_periods) -> u64` | customer | Approves exactly `amount × max_periods` to Tab and charges period 1 (unless there's a trial). |
| `collect(sub_id) -> i128` | anyone | Charges one period if it's due. |
| `cancel(caller, sub_id)` | customer or merchant | Stops the tab. A customer cancel returns the unused allowance. |
| `renew_allowance(sub_id)` | customer | Restores exactly what's left, e.g. after a long plan's allowance expires. |
| `plan`, `subscription`, `plans_of`, `subs_of`, `is_due`, `plan_count`, `sub_count` | — | Views. |

Events: `plan_created`, `plan_updated`, `subscribed`, `charged`, `cancelled`. The landing page's live section and the app's activity feeds read all five straight from RPC.

## How to run

**Requirements:** Node 22.12+ and pnpm 10. Rust and the Stellar CLI are only needed to run the contract tests or deploy your own copy.

```sh
pnpm install
pnpm dev            # builds the typed client, then starts the web app at http://localhost:5173
```

That's all you need. The app talks to the contract already deployed on testnet, and no environment variables are required.

**Trying it in the browser.** The site has two parts: a landing page at `#/` and the app under `#/app` (the **Open app** button). The app keeps a **demo merchant** and a **demo customer** in your browser, funded automatically by friendbot, so you can play both sides without installing a wallet. Switch between them with **Acting as** in the sidebar, or connect Varial, xBull, Albedo, Lobstr or Hana from the account menu.

The first time you open the app, Cap (the capsule mascot) gives a short welcome and a tour of the dashboard. Replay it any time with **Tour** in the sidebar.

1. Open **Merchant desk** (it switches to the demo merchant). Publish a plan, or click the **Live demo** template for a 1-minute period.
2. Click **Link** on the plan card and open the checkout link (it switches to the demo customer). Pick a cap and subscribe. The first period is charged right away.
3. Back on **Merchant desk**, turn on **Auto-collect**. Once a minute a charge lands and the keeper log shows it. Collecting twice in the same minute is refused.
4. On **My tabs**, cancel. Collection stops and the allowance goes back to 0.

The **Plans** page also lists ready-made plans on testnet (monthly, weekly, yearly, with and without free trials, and a 1-minute live demo), so a customer can start without making a plan first.

The landing page has a **Try to overcharge it** section. It runs the contract's rules in the browser, with nothing sent, so you can try four ways of overcharging and watch each one get refused.

### Other commands

```sh
cargo test                          # 15 contract unit tests
./scripts/setup.sh && pnpm demo     # the whole flow from the CLI, printing every tx link (~2.5 min)
./scripts/demo-token.sh             # the same with a stablecoin (issues test TUSD, ~2.5 min)
pnpm --filter web build && pnpm --filter web preview &
APP_URL=http://localhost:4173 pnpm --filter web e2e   # browser end-to-end test against testnet

# Merchant keeper: collects everything due on your plans
MERCHANT_SECRET=$(stellar keys show tab-merchant) pnpm --filter tab-keeper start

./scripts/deploy.sh                 # deploy your own copy and regenerate the client
```

## Verify it on testnet

From `./scripts/demo.sh` against the deployed contract:

| Step | Transaction |
|---|---|
| Merchant creates "Demo Pro" (5 XLM / 60s) | [`3e3e4508…`](https://stellar.expert/explorer/testnet/tx/3e3e45089b2779859f6e2939fe04b6ce4db83fb9e4bc8ebb8e1b233ade099834) |
| Customer subscribes, capped at 3 payments; period 1 charged | [`8e2c2603…`](https://stellar.expert/explorer/testnet/tx/8e2c2603434cd80d0471dd3f59de4d41dbf4470040e3a41a246ace41e77ccf43) |
| Collect again right away | refused in simulation: `Error(Contract, #9)` NotDue |
| Merchant collects period 2 after 60s | [`e74087fa…`](https://stellar.expert/explorer/testnet/tx/e74087fa79afb27e12dcd76b9182d51f0395e95176d96b35b3fb1a75d86bf87c) |
| Customer cancels; allowance goes back to 0 | [`2ad02992…`](https://stellar.expert/explorer/testnet/tx/2ad029929b292d80a9255af2290c0ddc2a839ec135ef6d04572a5b07d40bd1c0) |
| Collect after cancel | refused in simulation: `Error(Contract, #8)` NotActive |
| Keeper collects a due period on its own | [`cdc43b23…`](https://stellar.expert/explorer/testnet/tx/cdc43b2320647859cecd0030819120e75adcf88b7fc2d601875761ec1fb2ead2) |

**With a stablecoin.** `./scripts/demo-token.sh` issues a test dollar token, TUSD: a classic Stellar asset wrapped by its Stellar Asset Contract ([`CCXZT7RK…`](https://stellar.expert/explorer/testnet/contract/CCXZT7RK3JGMFBGIZWVQ5GCHXQHONOFTQQYMJSTEFSKGNQBJQ473HNXE)), which is how USDC and EURC work on Stellar. It then runs a capped plan priced in TUSD through the same deployed contract:

| Step | Transaction |
|---|---|
| Merchant creates "Stable Pro" (2 TUSD / 60s) | [`7551cfc6…`](https://stellar.expert/explorer/testnet/tx/7551cfc625cf9bcb95531f9d89b9596939ab1df70cbfbf70e7cea17ca07bcc65) |
| Customer subscribes, capped at 2 payments; period 1 charged | [`644b61d1…`](https://stellar.expert/explorer/testnet/tx/644b61d155911f34503876e238582bab94cb243ddbe15fea6b2ff1b5ecdfcf1b) |
| Collect again right away | refused in simulation: `Error(Contract, #9)` NotDue |
| Merchant collects period 2, the last under the cap | [`d3e9fb10…`](https://stellar.expert/explorer/testnet/tx/d3e9fb100282782b65b1ecd59049d2baba5951e807c02b29cd476bbb9028dd52) |
| Third charge a period later | refused in simulation: `Error(Contract, #8)` NotActive (cap reached, tab `Completed`) |
| Customer cancels another TUSD tab mid-way; TUSD allowance goes back to 0 | [`e5e95023…`](https://stellar.expert/explorer/testnet/tx/e5e95023a7063edc8e3cebfe06f367ce6c3b1f171fe1ffc845470cd3f54b142e) |

The customer paid exactly 4.00 TUSD and the merchant received exactly 4.00 TUSD.

## Screenshots

Taken from the running app against testnet.

| Dashboard | My tabs |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![My tabs](docs/screenshots/my-tabs.png) |

| Checkout | Merchant desk |
|---|---|
| ![Checkout](docs/screenshots/checkout.png) | ![Merchant desk](docs/screenshots/merchant.png) |

| Plans | Try to overcharge it |
|---|---|
| ![Plans](docs/screenshots/plans.png) | ![Rules simulator](docs/screenshots/simulator.png) |

| Live contract events | For developers |
|---|---|
| ![Live feed](docs/screenshots/live-feed.png) | ![Developers](docs/screenshots/developers.png) |

## Design notes

- **Allowance, not custody.** Subscribing calls the token's own `approve` for exactly the cap, with Tab as the only spender, and Tab moves funds with `transfer_from` straight from customer to merchant. Any account that can sign a SEP-41 approval can subscribe.
- **A stable signature.** The customer signs the nested `approve`, including its expiry ledger. If that expiry depended on the exact current ledger, it would change between simulation and submission and the signature would be rejected. That happened during development and the unit tests didn't catch it, because they mock auth. Tab now rounds the expiry down to a whole day of ledgers. A test (`allowance_expiry_is_stable_across_nearby_ledgers`) pins this down.
- **Cheap for users.** Storage is topped up to 30 days only when fewer than 15 days remain. The deployer pre-pays rent for code and instance (`scripts/deploy.sh`), so no user call carries a large one-off rent fee. Fees measured on testnet (the transactions above):

| Call | Fee |
|---|---|
| publish a plan | 0.20 XLM |
| subscribe (includes the first charge) | 0.45 XLM |
| collect | about 0.001 XLM |
| cancel | about 0.001 XLM |

Before this change, the first call after deploy paid about 160 XLM in rent.
- **Test data stays out of the way.** Plans #1 to #9 on the shared testnet contract, and any plan named `E2E plan …`, come from our own browser tests. They can't be deleted on chain, so the public Plans list leaves them out (`isListed` in `web/src/lib/config.ts`). Plans priced in other tokens, such as the TUSD demo plan, are also left out of that list, because the browser demo accounts only hold XLM. A merchant still sees their own plans on the Merchant desk.
- **No back-billing by construction.** `next_due` always jumps to the first period boundary after "now", so a late collect can never stack up periods.

## Status: what's done and what isn't

**Done and verified on testnet:**
- The contract, with 15 unit tests.
- The CLI end-to-end flow, in native XLM and in a SAC-wrapped stablecoin.
- The browser end-to-end flow with the demo accounts (publish, subscribe, see the tab, cancel), on desktop and mobile widths.
- The merchant keeper.
- The live event feed.

**Not done or not verified:**
- **Browser wallets.** Signing through Stellar Wallets Kit (Varial, xBull and others) is wired up but hasn't been tested end to end; automated tests use the demo keys. Wallets sign the same transactions, so it should work, but it's unconfirmed.
- **Passkey smart accounts and sponsored fees.** Planned but not built. Tab only needs a standard token approval, so it should be compatible.
- **Circle's USDC and EURC specifically.** Verified with native XLM and with a SAC-wrapped test stablecoin (TUSD, above), which is the same token interface USDC and EURC use. Circle's own testnet tokens haven't been run through it.
- **Plan subscriber lists.** The merchant dashboard scans recent subscriptions (up to 150). At scale, an indexer over the `subscribed` events would replace this.
- **No audit.** Testnet only.

## License

MIT
