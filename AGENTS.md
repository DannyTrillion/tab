# Agent instructions

Tab: capped recurring payments on Stellar. A Soroban contract plus a static React app, a typed client and a keeper.

## How to run (the one command)

```sh
pnpm install && pnpm dev     # http://localhost:5173, talks to the contract already on testnet
```

No environment variables or secrets are needed. Optional: `VITE_TAB_CONTRACT` and `VITE_RPC_URL` point the web app elsewhere.

## Layout

- `contracts/tab/src/lib.rs`: the contract (`#![no_std]`). `test.rs` holds its unit tests.
- `packages/tab-client/`: TypeScript bindings **generated** by `stellar contract bindings typescript`. Don't hand-edit `src/index.ts`; regenerate it with `scripts/deploy.sh`.
- `packages/agent/`: agent budgets. `gate.mjs` is a reusable check an API uses to serve only paid-up Tab subscribers (signed headers, collects due periods itself); `demo.mjs` runs merchant API + capped agent end to end with fresh keys.
- `packages/keeper/keeper.mjs`: collects due subscriptions for a merchant (`MERCHANT_SECRET`, optional `ONCE=1`).
- `web/`: Vite + React 19 + Tailwind v4. `src/lib/chain.ts` is the only module that talks to the network.
  Landing page at `#/` (`src/pages/Home.tsx`, sections in `src/components/landing/`); the app under `#/app/...` (`src/components/AppShell.tsx`, shared app pieces in `src/components/app.tsx`). The public Plans list hides development test plans via `isListed` in `src/lib/config.ts`.
- `web/e2e/flow.mjs`: Playwright browser test against testnet (needs `vite preview` or `pnpm dev` running).
- `web/e2e/screenshots.mjs` (`pnpm --filter web shots`) retakes the README screenshots; `web/e2e/video.mjs` (`pnpm --filter web video`, needs ffmpeg) records the demo video. Both run real testnet transactions with the demo accounts.
- `scripts/`: `setup.sh` (CLI identities), `demo.sh` (CLI end to end), `demo-token.sh` (the same with a test stablecoin), `deploy.sh` (own deployment).

## Build and test

```sh
cargo test                  # contract unit tests (CI also runs cargo fmt --check and clippy -D warnings)
pnpm --filter web test      # web unit tests (vitest)
stellar contract build      # WASM → target/wasm32v1-none/release/tab.wasm (don't use plain cargo build)
pnpm build                  # client + web production build (type-checks)
./scripts/setup.sh && pnpm demo
```

The `wasm32v1-none` Rust target is required (`rustup target add wasm32v1-none`).

## Things that bite

- Unit tests use `mock_all_auths`, so they can't catch signature mismatches between simulation and submission. Run `pnpm demo` against testnet after changing anything that goes into a signed sub-invocation (for example the `approve` arguments in `subscribe`).
- Don't extend storage to `max_ttl()` inside user calls; that costs the caller about 160 XLM of rent on testnet. Use the `BUMP_THRESHOLD` and `EXTEND_TO` constants.
- RPC `getEvents` scans a bounded ledger range per request; page with the cursor (see `recentCharges` in `web/src/lib/chain.ts`).
