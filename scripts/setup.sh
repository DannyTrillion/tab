#!/usr/bin/env bash
# Create and fund the two testnet identities the CLI demo uses. Safe to re-run.
set -euo pipefail
for k in tab-merchant tab-alice; do
  if stellar keys address "$k" >/dev/null 2>&1; then
    echo "✓ $k exists: $(stellar keys address "$k")"
  else
    stellar keys generate "$k" --network testnet --fund >/dev/null
    echo "✓ $k created and funded: $(stellar keys address "$k")"
  fi
done
