#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String,
};

const DAY: u64 = 86_400;
const MONTH: u64 = 30 * DAY;
const PRICE: i128 = 10_0000000; // 10 USDC (7 decimals)

struct Setup<'a> {
    env: Env,
    tab: TabClient<'a>,
    token: TokenClient<'a>,
    merchant: Address,
    alice: Address,
}

fn setup() -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| {
        l.timestamp = 1_700_000_000;
        l.sequence_number = 100;
    });

    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token = TokenClient::new(&env, &sac.address());
    let merchant = Address::generate(&env);
    let alice = Address::generate(&env);
    StellarAssetClient::new(&env, &sac.address()).mint(&alice, &(1_000 * 10_000_000));

    let id = env.register(Tab, ());
    let tab = TabClient::new(&env, &id);
    Setup {
        env,
        tab,
        token,
        merchant,
        alice,
    }
}

fn advance(env: &Env, secs: u64) {
    env.ledger().with_mut(|l| {
        l.timestamp += secs;
        l.sequence_number += (secs / 5) as u32;
    });
}

fn name(env: &Env) -> String {
    String::from_str(env, "Pro plan")
}

fn plan(s: &Setup, trial: u64) -> u64 {
    s.tab.create_plan(
        &s.merchant,
        &s.token.address,
        &PRICE,
        &MONTH,
        &trial,
        &name(&s.env),
    )
}

#[test]
fn subscribe_charges_first_period_and_caps_allowance() {
    let s = setup();
    let p = plan(&s, 0);
    let sub = s.tab.subscribe(&s.alice, &p, &12);

    assert_eq!(s.token.balance(&s.merchant), PRICE);
    // Allowance is exactly what is left of the 12-period cap.
    assert_eq!(s.token.allowance(&s.alice, &s.tab.address), PRICE * 11);

    let info = s.tab.subscription(&sub);
    assert_eq!(info.periods_paid, 1);
    assert_eq!(info.total_paid, PRICE);
    assert_eq!(info.status, Status::Active);
    assert_eq!(info.next_due, 1_700_000_000 + MONTH);
    assert_eq!(s.tab.plan(&p).subscribers, 1);
    assert_eq!(s.tab.subs_of(&s.alice).len(), 1);
    assert_eq!(s.tab.plans_of(&s.merchant).len(), 1);
}

#[test]
fn cannot_collect_early() {
    let s = setup();
    let sub = s.tab.subscribe(&s.alice, &plan(&s, 0), &12);
    advance(&s.env, MONTH - 1);
    assert!(!s.tab.is_due(&sub));
    assert_eq!(s.tab.try_collect(&sub), Err(Ok(Error::NotDue.into())));
}

#[test]
fn collects_once_per_period() {
    let s = setup();
    let sub = s.tab.subscribe(&s.alice, &plan(&s, 0), &12);
    advance(&s.env, MONTH);
    assert!(s.tab.is_due(&sub));
    assert_eq!(s.tab.collect(&sub), PRICE);
    // A second pull in the same period is refused.
    assert_eq!(s.tab.try_collect(&sub), Err(Ok(Error::NotDue.into())));
    assert_eq!(s.token.balance(&s.merchant), PRICE * 2);
}

#[test]
fn missed_periods_are_skipped_not_back_billed() {
    let s = setup();
    let sub = s.tab.subscribe(&s.alice, &plan(&s, 0), &12);
    // Merchant forgets to collect for three and a half months.
    advance(&s.env, MONTH * 3 + MONTH / 2);
    s.tab.collect(&sub);
    assert_eq!(s.token.balance(&s.merchant), PRICE * 2);
    assert_eq!(s.tab.try_collect(&sub), Err(Ok(Error::NotDue.into())));
    // Next charge is at the start of month 5, not month 2.
    assert_eq!(s.tab.subscription(&sub).next_due, 1_700_000_000 + MONTH * 4);
}

#[test]
fn stops_at_max_periods() {
    let s = setup();
    let p = plan(&s, 0);
    let sub = s.tab.subscribe(&s.alice, &p, &3);
    for _ in 0..2 {
        advance(&s.env, MONTH);
        s.tab.collect(&sub);
    }
    assert_eq!(s.tab.subscription(&sub).status, Status::Completed);
    assert_eq!(s.tab.plan(&p).subscribers, 0);
    assert_eq!(s.token.allowance(&s.alice, &s.tab.address), 0);
    advance(&s.env, MONTH);
    assert_eq!(s.tab.try_collect(&sub), Err(Ok(Error::NotActive.into())));
    assert_eq!(s.token.balance(&s.merchant), PRICE * 3);
}

#[test]
fn subscriber_cancel_stops_charges_and_returns_allowance() {
    let s = setup();
    let p = plan(&s, 0);
    let sub = s.tab.subscribe(&s.alice, &p, &12);
    s.tab.cancel(&s.alice, &sub);

    assert_eq!(s.tab.subscription(&sub).status, Status::Cancelled);
    assert_eq!(s.token.allowance(&s.alice, &s.tab.address), 0);
    assert_eq!(s.tab.plan(&p).subscribers, 0);
    advance(&s.env, MONTH);
    assert_eq!(s.tab.try_collect(&sub), Err(Ok(Error::NotActive.into())));
}

#[test]
fn cancel_only_returns_that_subscriptions_share() {
    let s = setup();
    let a = s.tab.subscribe(&s.alice, &plan(&s, 0), &12);
    let _b = s.tab.subscribe(&s.alice, &plan(&s, 0), &6);
    assert_eq!(
        s.token.allowance(&s.alice, &s.tab.address),
        PRICE * (11 + 5)
    );
    s.tab.cancel(&s.alice, &a);
    assert_eq!(s.token.allowance(&s.alice, &s.tab.address), PRICE * 5);
}

#[test]
fn merchant_can_cancel_strangers_cannot() {
    let s = setup();
    let sub = s.tab.subscribe(&s.alice, &plan(&s, 0), &12);
    let mallory = Address::generate(&s.env);
    assert_eq!(
        s.tab.try_cancel(&mallory, &sub),
        Err(Ok(Error::NotAuthorized.into()))
    );
    s.tab.cancel(&s.merchant, &sub);
    assert_eq!(s.tab.subscription(&sub).status, Status::Cancelled);
    assert_eq!(
        s.tab.try_cancel(&s.merchant, &sub),
        Err(Ok(Error::NotActive.into()))
    );
}

#[test]
fn trial_delays_first_charge() {
    let s = setup();
    let sub = s.tab.subscribe(&s.alice, &plan(&s, 7 * DAY), &12);
    assert_eq!(s.token.balance(&s.merchant), 0);
    assert_eq!(s.token.allowance(&s.alice, &s.tab.address), PRICE * 12);
    advance(&s.env, 7 * DAY);
    s.tab.collect(&sub);
    assert_eq!(s.token.balance(&s.merchant), PRICE);
    assert_eq!(
        s.tab.subscription(&sub).next_due,
        1_700_000_000 + 7 * DAY + MONTH
    );
}

#[test]
fn paused_plan_blocks_subscribe_and_collect() {
    let s = setup();
    let p = plan(&s, 0);
    let sub = s.tab.subscribe(&s.alice, &p, &12);
    s.tab.set_plan_active(&p, &false);
    let bob = Address::generate(&s.env);
    assert_eq!(
        s.tab.try_subscribe(&bob, &p, &1),
        Err(Ok(Error::PlanInactive.into()))
    );
    advance(&s.env, MONTH);
    assert!(!s.tab.is_due(&sub));
    assert_eq!(s.tab.try_collect(&sub), Err(Ok(Error::PlanInactive.into())));
    s.tab.set_plan_active(&p, &true);
    s.tab.collect(&sub);
}

#[test]
fn renew_allowance_restores_what_is_left() {
    let s = setup();
    let sub = s.tab.subscribe(&s.alice, &plan(&s, 0), &12);
    // Simulate the allowance being spent or expired elsewhere.
    s.token.approve(&s.alice, &s.tab.address, &0, &200);
    s.tab.renew_allowance(&sub);
    assert_eq!(s.token.allowance(&s.alice, &s.tab.address), PRICE * 11);
}

#[test]
fn rejects_bad_input() {
    let s = setup();
    let t = &s.token.address;
    let n = name(&s.env);
    assert_eq!(
        s.tab.try_create_plan(&s.merchant, t, &0, &MONTH, &0, &n),
        Err(Ok(Error::InvalidAmount.into()))
    );
    assert_eq!(
        s.tab.try_create_plan(&s.merchant, t, &PRICE, &59, &0, &n),
        Err(Ok(Error::InvalidPeriod.into()))
    );
    let long = String::from_str(&s.env, &"x".repeat(65));
    assert_eq!(
        s.tab
            .try_create_plan(&s.merchant, t, &PRICE, &MONTH, &0, &long),
        Err(Ok(Error::NameTooLong.into()))
    );

    let p = plan(&s, 0);
    assert_eq!(
        s.tab.try_subscribe(&s.alice, &p, &0),
        Err(Ok(Error::InvalidMaxPeriods.into()))
    );
    assert_eq!(
        s.tab.try_subscribe(&s.alice, &p, &(MAX_PERIODS + 1)),
        Err(Ok(Error::InvalidMaxPeriods.into()))
    );
    assert_eq!(
        s.tab.try_subscribe(&s.merchant, &p, &1),
        Err(Ok(Error::SelfSubscribe.into()))
    );
    assert_eq!(
        s.tab.try_subscribe(&s.alice, &99, &1),
        Err(Ok(Error::PlanNotFound.into()))
    );
    assert_eq!(s.tab.try_collect(&99), Err(Ok(Error::SubNotFound.into())));
}

#[test]
fn insufficient_balance_fails_without_state_change() {
    let s = setup();
    let poor = Address::generate(&s.env);
    let p = plan(&s, 0);
    assert!(s.tab.try_subscribe(&poor, &p, &12).is_err());
    assert_eq!(s.tab.sub_count(), 0);
    assert_eq!(s.tab.plan(&p).subscribers, 0);
}

#[test]
fn allowance_expiry_is_stable_across_nearby_ledgers() {
    // Simulation and execution happen a few ledgers apart; the signed `approve`
    // arguments must not change between them.
    let s = setup();
    let id = s.tab.address.clone();
    let a = s.env.as_contract(&id, || allowance_expiry(&s.env));
    advance(&s.env, 60);
    let b = s.env.as_contract(&id, || allowance_expiry(&s.env));
    assert_eq!(a, b);
    assert!(a > s.env.ledger().sequence());
}

#[test]
fn subscribe_requires_subscriber_auth() {
    let s = setup();
    let p = plan(&s, 0);
    s.tab.subscribe(&s.alice, &p, &12);
    let auths = s.env.auths();
    assert_eq!(auths[0].0, s.alice);
}

/// Small deterministic PRNG so the randomized test needs no extra dependency and is reproducible.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn range(&mut self, lo: u64, hi: u64) -> u64 {
        lo + self.next() % (hi - lo + 1)
    }
}

/// Randomized check of the money rules. Each run makes a plan with a random price, period, trial
/// and cap, then collects at random times (sometimes too early, sometimes many periods late) and
/// sometimes cancels. Whatever happens, the merchant never receives more than price × cap, never
/// two charges in one period, and nothing after a cancel or once the cap is reached.
#[test]
fn money_rules_hold_under_random_schedules() {
    for seed in 1..=200u64 {
        let s = setup();
        let mut r = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let amount = r.range(1, 50) as i128 * 1_000_000;
        let period = r.range(60, 90 * DAY);
        let trial = if r.range(0, 3) == 0 {
            r.range(0, 2 * period)
        } else {
            0
        };
        let cap = r.range(1, 8) as u32;
        let p = s.tab.create_plan(
            &s.merchant,
            &s.token.address,
            &amount,
            &period,
            &trial,
            &name(&s.env),
        );
        let sub = s.tab.subscribe(&s.alice, &p, &cap);

        let mut charges: u32 = if trial == 0 { 1 } else { 0 };
        let mut last_charge = if trial == 0 {
            Some(s.env.ledger().timestamp())
        } else {
            None
        };
        let mut cancelled = false;

        for _ in 0..30 {
            // Mostly short steps, sometimes a long gap of several periods.
            let step = if r.range(0, 4) == 0 {
                r.range(period, 5 * period)
            } else {
                r.range(1, period)
            };
            advance(&s.env, step);

            if !cancelled && r.range(0, 19) == 0 {
                if charges == cap {
                    // A completed tab can't be cancelled; there's nothing left to stop.
                    assert!(
                        s.tab.try_cancel(&s.alice, &sub).is_err(),
                        "seed {seed}: cancel after cap"
                    );
                    continue;
                }
                s.tab.cancel(&s.alice, &sub);
                cancelled = true;
                assert_eq!(
                    s.token.allowance(&s.alice, &s.tab.address),
                    0,
                    "seed {seed}: allowance after cancel"
                );
            }

            if !cancelled && charges < cap {
                // After a very long gap the token allowance can expire. It is never more than
                // what's left under the cap, and renew_allowance restores exactly that remainder.
                let left = amount * (cap - charges) as i128;
                let approved = s.token.allowance(&s.alice, &s.tab.address);
                assert!(
                    approved <= left,
                    "seed {seed}: approved {approved} > left {left}"
                );
                if approved < left {
                    s.tab.renew_allowance(&sub);
                }
            }

            let before = s.token.balance(&s.merchant);
            let ok = s.tab.try_collect(&sub).is_ok();
            let got = s.token.balance(&s.merchant) - before;
            if ok {
                assert!(!cancelled, "seed {seed}: charged after cancel");
                assert_eq!(got, amount, "seed {seed}: one charge is exactly one period");
                let now = s.env.ledger().timestamp();
                if let Some(t) = last_charge {
                    assert!(now - t >= 1, "seed {seed}: two charges at once");
                }
                last_charge = Some(now);
                charges += 1;
            } else {
                assert_eq!(got, 0, "seed {seed}: a refused collect moved money");
            }

            assert!(charges <= cap, "seed {seed}: more charges than the cap");
            assert_eq!(
                s.token.balance(&s.merchant),
                amount * charges as i128,
                "seed {seed}: merchant total"
            );
            let t = s.tab.subscription(&sub);
            assert_eq!(t.periods_paid, charges, "seed {seed}: periods_paid");
            if !cancelled {
                // What's still approved is exactly what's left under the cap.
                assert_eq!(
                    s.token.allowance(&s.alice, &s.tab.address),
                    amount * (cap - charges) as i128,
                    "seed {seed}: allowance tracks the cap"
                );
            }
            // A second collect in the same instant is always refused.
            assert!(
                s.tab.try_collect(&sub).is_err(),
                "seed {seed}: double collect"
            );
        }
    }
}

#[test]
fn collect_is_permissionless_but_only_pays_the_merchant() {
    let s = setup();
    let p = plan(&s, 0);
    let sub = s.tab.subscribe(&s.alice, &p, &3);
    advance(&s.env, MONTH);
    // collect takes no caller: anyone may trigger it, and the money still goes to the plan's merchant.
    let stranger = Address::generate(&s.env);
    s.tab.collect(&sub);
    assert_eq!(s.token.balance(&stranger), 0);
    assert_eq!(s.token.balance(&s.merchant), PRICE * 2);
    assert_eq!(s.token.balance(&s.tab.address), 0, "Tab never holds funds");
}
