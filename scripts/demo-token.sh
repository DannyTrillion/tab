#!/usr/bin/env bash
# Tab with a token other than XLM, end to end on testnet.
# Issues a test stablecoin "TUSD" from tab-deployer: a classic Stellar asset wrapped by its
# Stellar Asset Contract, the same way USDC and EURC work on Stellar. Then runs a capped
# plan priced in TUSD through the deployed Tab contract. Needs scripts/setup.sh first.
set -euo pipefail
TAB=${TAB:-$(cat .tab-contract-id)}
NET=(--network testnet)
I=$(stellar keys address tab-deployer)
M=$(stellar keys address tab-merchant)
A=$(stellar keys address tab-alice)
ASSET="TUSD:$I"

quiet() { "$@" >/dev/null 2>&1 || true; }
inv() { local src=$1; shift
  stellar contract invoke --id "$TAB" "${NET[@]}" --source-account "$src" -- "$@" 2>&1 \
    | grep -E "tx/|^[0-9\"{\[]|rror" | grep -v "Error event" || true; }
tok() { stellar contract invoke --id "$TOKEN" "${NET[@]}" --source-account tab-alice --send=no -- "$@" 2>/dev/null | tr -d '"'; }
tusd() { python3 -c "print(f'{int($1)/1e7:,.2f} TUSD')"; }

echo "1) Issue TUSD and deploy its token contract (skipped if it already exists)"
quiet stellar contract asset deploy --asset "$ASSET" --source-account tab-deployer "${NET[@]}"
TOKEN=$(stellar contract id asset --asset "$ASSET" "${NET[@]}")
echo "   TUSD token contract: $TOKEN"
quiet stellar tx new change-trust --source-account tab-merchant --line "$ASSET" "${NET[@]}"
quiet stellar tx new change-trust --source-account tab-alice --line "$ASSET" "${NET[@]}"
stellar tx new payment --source-account tab-deployer --destination "$A" --asset "$ASSET" \
  --amount 1000000000 "${NET[@]}" >/dev/null 2>&1
echo "   Alice holds $(tusd "$(tok balance --id "$A")")"
M0=$(tok balance --id "$M"); A0=$(tok balance --id "$A")

echo; echo "2) Merchant publishes 'Stable Pro': 2 TUSD every 60 seconds"
PLAN=$(inv tab-merchant create_plan --merchant "$M" --token "$TOKEN" --amount 20000000 \
  --period 60 --trial 0 --name '"Stable Pro (TUSD)"' | tee /dev/stderr | tail -1)
echo; echo "3) Alice subscribes, capped at 2 payments (period 1 charged now)"
SUB=$(inv tab-alice subscribe --subscriber "$A" --plan_id "$PLAN" --max_periods 2 | tee /dev/stderr | tail -1)
echo "   Allowance for Tab: $(tusd "$(tok allowance --from "$A" --spender "$TAB")")"
echo; echo "4) Collect again right away: refused (Error #9 NotDue)"
inv tab-merchant collect --sub_id "$SUB"
echo; echo "   waiting 65s for the next period..."; sleep 65
echo "5) Merchant collects period 2, the last one under the cap"
inv tab-merchant collect --sub_id "$SUB"
echo; echo "6) Wait another period and try a third charge: refused (Error #8 NotActive, cap reached)"
sleep 65; inv tab-merchant collect --sub_id "$SUB"
echo
echo "Alice paid:        $(tusd $(( A0 - $(tok balance --id "$A") )))"
echo "Merchant received: $(tusd $(( $(tok balance --id "$M") - M0 )))"
echo "Allowance left:    $(tusd "$(tok allowance --from "$A" --spender "$TAB")")"
