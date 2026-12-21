#!/usr/bin/env bash
# Build, test and deploy your own copy of Tab to testnet, then point the web app at it.
#   ./scripts/deploy.sh            (uses identity `tab-deployer`, created if missing)
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=${SOURCE:-tab-deployer}
stellar keys address "$SRC" >/dev/null 2>&1 || stellar keys generate "$SRC" --network testnet --fund

cargo test --quiet
stellar contract build
ID=$(stellar contract deploy --wasm target/wasm32v1-none/release/tab.wasm --source-account "$SRC" --network testnet --alias tab | tail -1)
echo "$ID" > .tab-contract-id

# Pre-pay rent for code and instance so no user call ever has to.
stellar contract extend --id "$ID" --durability persistent --ledgers-to-extend 500000 --source-account "$SRC" --network testnet >/dev/null
stellar contract extend --wasm target/wasm32v1-none/release/tab.wasm --durability persistent --ledgers-to-extend 500000 --source-account "$SRC" --network testnet >/dev/null

# Regenerate the typed client with the new contract ID baked in.
stellar contract bindings typescript --network testnet --contract-id "$ID" --output-dir packages/tab-client --overwrite >/dev/null
node -e "const f='packages/tab-client/package.json',p=require('./'+f);p.dependencies['@stellar/stellar-sdk']='^17.4.0';p.devDependencies.typescript='^5.9.0';require('fs').writeFileSync(f,JSON.stringify(p,null,2))"
pnpm install --silent && pnpm --filter tab-client build
echo "✅ Tab deployed: $ID"
