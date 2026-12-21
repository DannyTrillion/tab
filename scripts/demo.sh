#!/usr/bin/env bash
# End-to-end Tab demo on testnet. Needs funded identities tab-merchant and tab-alice
# (scripts/setup.sh creates them). Prints a link to every transaction.
set -euo pipefail
TAB=${TAB:-$(cat .tab-contract-id)}
XLM=$(stellar contract id asset --asset native --network testnet)
M=$(stellar keys address tab-merchant)
A=$(stellar keys address tab-alice)

inv() { local src=$1; shift
  stellar contract invoke --id "$TAB" --network testnet --source-account "$src" -- "$@" 2>&1 \
    | grep -E "tx/|^[0-9\"{\[]|rror" | grep -v "Error event" || true; }
bal() { stellar contract invoke --id "$XLM" --network testnet --source-account tab-alice --send=no \
    -- balance --id "$1" 2>/dev/null | tr -d '"'; }
xlm() { python3 -c "print(f'{int($1)/1e7:,.2f} XLM')"; }

echo "Tab contract: $TAB"
echo "Merchant: $M"; echo "Alice:    $A"; echo
M0=$(bal "$M")
echo "1) Merchant publishes 'Demo Pro': 5 XLM every 60 seconds"
PLAN=$(inv tab-merchant create_plan --merchant "$M" --token "$XLM" --amount 50000000 \
  --period 60 --trial 0 --name '"Demo Pro"' | tee /dev/stderr | tail -1)
echo; echo "2) Alice subscribes for at most 3 periods (first one is charged now)"
SUB=$(inv tab-alice subscribe --subscriber "$A" --plan_id "$PLAN" --max_periods 3 | tee /dev/stderr | tail -1)
echo; echo "3) Merchant tries to collect again right away: refused (Error #9 NotDue)"
inv tab-merchant collect --sub_id "$SUB"
echo; echo "   waiting 65s for the next period..."; sleep 65
echo "4) Merchant collects period 2"
inv tab-merchant collect --sub_id "$SUB"
echo; echo "5) Alice cancels: remaining allowance is handed back"
inv tab-alice cancel --caller "$A" --sub_id "$SUB"
echo; echo "6) Merchant tries to collect after cancel: refused (Error #8 NotActive)"
sleep 60; inv tab-merchant collect --sub_id "$SUB"
echo
echo "Allowance left for Tab: $(stellar contract invoke --id "$XLM" --network testnet --source-account tab-alice --send=no -- allowance --from "$A" --spender "$TAB" 2>/dev/null)"
echo "Merchant received (net of its own fees): $(xlm $(( $(bal "$M") - M0 )))"
