# Tab: subscriptions that can't overcharge

**Live app:** https://dannytrillion.github.io/tab/ (testnet)
**Code:** https://github.com/DannyTrillion/tab
**Demo video:** https://youtu.be/Hp9j7rRyc1M (1:54)
**Contract (testnet):** `CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7`
**Run it yourself:** `pnpm install && pnpm dev`. No keys, no env vars, no wallet needed.

## The problem

Recurring payments on-chain come in two bad shapes today. Either the customer signs every single payment, which kills subscriptions, or they approve the merchant for an unlimited amount, which turns every SaaS bill into counterparty risk. Card networks solved this decades ago with mandates and chargebacks. Stellar has nothing equivalent yet.

## What Tab does

A merchant publishes a plan: "2 USDC every month". A customer subscribes and picks a hard cap, for example 6 payments. A Soroban contract then lets the merchant pull **one payment per period, never more, never early, never after the cap or a cancel**. The customer can cancel in one transaction and gets the unused allowance back in that same transaction.

Tab never holds funds. Subscribing calls the token's own `approve` for exactly `amount × cap`, with Tab as the only spender, and each charge is a `transfer_from` straight from customer to merchant. There is no admin key and no upgrade function.

## Working product

Everything below can be checked from the repo or on testnet:

- **Contract:** 6 user functions plus views, 17 unit tests (`cargo test`), including a randomized check of the money rules over 200 schedules, deployed on testnet.
- **Web app** (React 19, no backend, reads the chain directly):
  - landing page with an in-browser "try to overcharge it" simulator of the contract's rules
  - customer dashboard, Plans browser, checkout links, My tabs with one-tap cancel
  - Merchant desk with a plan composer, subscriber list, manual collect and auto-collect
  - a live feed of contract events
  - a first-run tour
- **Demo accounts:** two demo accounts are funded by friendbot, so a judge can play merchant and customer in one browser without installing a wallet. Stellar Wallets Kit is wired in for real wallets.
- **Keeper:** a Node keeper a merchant runs to collect everything that's due.
- **Tests and CI:**
  - a Playwright end-to-end test that plays both sides against testnet
  - `scripts/demo.sh`, a CLI end-to-end run where every step prints a stellar.expert link
  - GitHub Actions CI (contract tests + type-checked build) and Pages deploy

The README has a "what's done and what isn't" section. Real-wallet signing is verified with Albedo (subscribe, cancel, faucet, all linked in the README); the other wallets share that signing path but weren't each tried. There's no audit. We'd rather say that than have a judge find it.

## Innovation

Allowance-based pull payments exist on EVM chains, but they usually come with a custodial vault or an unlimited approval. Tab's twist is to make the **cap the customer's choice and the contract's invariant**:

- the allowance is exactly the cap, so the token contract enforces it even if Tab had a bug
- periods can't stack: a collect 3½ months late charges one period, not three
- `collect` is permissionless, so anyone can trigger a due charge (merchant, keeper or customer) and the money can only go to that plan's merchant
- the approval's expiry is rounded to a whole day of ledgers, so the signature the customer gives in simulation still matches at submission. Unit tests that mock auth miss this; we hit it on testnet and wrote it up in the README.

## Market fit

- **SaaS, newsletters, memberships** that want card-style recurring revenue in stablecoins without monthly signing.
- **Customers** who want to subscribe without signing a blank cheque.
- **AI agents:** a plan with a one-day period is a spending budget. "5 USDC a day for 30 days" lets an agent pay for an API without holding an open-ended approval. This is the use case we think grows fastest.

Merchants integrate with one checkout link (`#/app/pay/<plan>`) or the generated TypeScript client. A merchant needs no backend beyond the optional keeper.

## Code quality

- `#![no_std]` contract with typed errors (`NotDue`, `NotActive`, `PlanInactive`, …) and events for every state change.
- TypeScript client generated from the deployed contract, not hand-written.
- The web app touches the network in one module (`web/src/lib/chain.ts`).
- Rent handled deliberately: storage is bumped to 30 days only under a 15-day threshold, so no user call pays the ~160 XLM one-off rent we measured before that fix.
- `AGENTS.md` and the README explain how to build, test and deploy your own copy (`scripts/deploy.sh`).

## Tech stack

- **Contract:** Rust, soroban-sdk 30, `#![no_std]`, on Stellar testnet (Protocol 30)
- **Client:** TypeScript bindings generated with `stellar contract bindings typescript`, `@stellar/stellar-sdk` 17
- **Web app:** React 19, Vite, Tailwind v4, Motion, WebGL; Stellar Wallets Kit for real wallets
- **Ops:** Node keeper, Playwright end-to-end test, GitHub Actions CI and Pages

## Hackathon requirements

- **Public repo:** https://github.com/DannyTrillion/tab (MIT)
- **Runs on Stellar testnet:** contract `CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7`; every step of `pnpm demo` prints a stellar.expert transaction link
- **Run instructions:** `pnpm install && pnpm dev` (no keys or env vars), or the live app at https://dannytrillion.github.io/tab/
- **Demo video:** https://youtu.be/Hp9j7rRyc1M

## What's next

Passkey smart accounts with sponsored fees, so a customer subscribes with Face ID. An event indexer for merchants with thousands of subscribers. Mainnet after an audit.
