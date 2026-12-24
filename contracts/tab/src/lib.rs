#![no_std]
//! # Tab: capped recurring payments for any Stellar account
//!
//! A merchant publishes a **plan**: "`amount` of `token` every `period` seconds".
//! A subscriber opts in with a hard ceiling of `max_periods` payments. Subscribing
//! grants this contract a SEP-41 allowance of exactly `amount * max_periods`, and the
//! contract is the only spender. Its rules decide when a pull may happen:
//!
//! * at most one charge per period, never before it is due;
//! * missed periods are skipped, never back-billed;
//! * never more than `max_periods` charges in total;
//! * nothing at all after the subscriber or merchant cancels, or the merchant
//!   pauses the plan.
//!
//! Anyone may call [`Tab::collect`] (a merchant server, a keeper bot, the
//! subscriber): the money can only ever move from the subscriber to the plan's
//! merchant, and only when the rules above allow it.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, String, Vec,
};

/// Shortest period a plan may use. One minute keeps live demos practical.
pub const MIN_PERIOD: u64 = 60;
/// Longest a plan may run in one subscription.
pub const MAX_PERIODS: u32 = 520;
/// Longest a plan name may be, in bytes.
pub const MAX_NAME_LEN: u32 = 64;
/// Most subscriptions or plans one address can have indexed.
pub const MAX_INDEX: u32 = 200;

const DAY_LEDGERS: u32 = 17_280;
/// Entries are topped up to `EXTEND_TO` only once fewer than `BUMP_THRESHOLD`
/// ledgers remain, so a user pays a little rent at most once every few weeks.
/// The deployer extends code and instance further out-of-band
/// (`stellar contract extend`), so no user call ever pays that up-front rent.
const BUMP_THRESHOLD: u32 = 15 * DAY_LEDGERS;
const EXTEND_TO: u32 = 30 * DAY_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    PlanNotFound = 1,
    SubNotFound = 2,
    InvalidAmount = 3,
    InvalidPeriod = 4,
    InvalidMaxPeriods = 5,
    NameTooLong = 6,
    PlanInactive = 7,
    NotActive = 8,
    NotDue = 9,
    NotAuthorized = 10,
    Overflow = 11,
    SelfSubscribe = 12,
    IndexFull = 13,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plan {
    pub id: u64,
    pub merchant: Address,
    pub token: Address,
    /// Amount charged each period, in the token's smallest unit.
    pub amount: i128,
    /// Seconds between charges.
    pub period: u64,
    /// Seconds before the first charge. Zero charges on subscribe.
    pub trial: u64,
    pub name: String,
    pub active: bool,
    pub subscribers: u32,
    pub created_at: u64,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Active = 0,
    Cancelled = 1,
    Completed = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Subscription {
    pub id: u64,
    pub plan_id: u64,
    pub subscriber: Address,
    /// Earliest time (unix seconds) the next charge may happen.
    pub next_due: u64,
    pub max_periods: u32,
    pub periods_paid: u32,
    pub total_paid: i128,
    pub status: Status,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    PlanCount,
    SubCount,
    Plan(u64),
    Sub(u64),
    MerchantPlans(Address),
    SubscriberSubs(Address),
}

#[contractevent(topics = ["plan_created"], data_format = "map")]
pub struct PlanCreated {
    #[topic]
    pub plan_id: u64,
    #[topic]
    pub merchant: Address,
    pub token: Address,
    pub amount: i128,
    pub period: u64,
}

#[contractevent(topics = ["plan_updated"], data_format = "single-value")]
pub struct PlanUpdated {
    #[topic]
    pub plan_id: u64,
    pub active: bool,
}

#[contractevent(topics = ["subscribed"], data_format = "map")]
pub struct Subscribed {
    #[topic]
    pub sub_id: u64,
    #[topic]
    pub plan_id: u64,
    pub subscriber: Address,
    pub max_periods: u32,
}

#[contractevent(topics = ["charged"], data_format = "map")]
pub struct Charged {
    #[topic]
    pub sub_id: u64,
    #[topic]
    pub plan_id: u64,
    pub amount: i128,
    pub period: u32,
    pub next_due: u64,
}

#[contractevent(topics = ["cancelled"], data_format = "single-value")]
pub struct Cancelled {
    #[topic]
    pub sub_id: u64,
    pub by: Address,
}

#[contract]
pub struct Tab;

#[contractimpl]
impl Tab {
    // ------------------------------------------------------------------ merchants

    /// Publish a plan. Returns its id.
    pub fn create_plan(
        env: Env,
        merchant: Address,
        token: Address,
        amount: i128,
        period: u64,
        trial: u64,
        name: String,
    ) -> u64 {
        merchant.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        if period < MIN_PERIOD {
            panic_with_error!(&env, Error::InvalidPeriod);
        }
        if name.len() > MAX_NAME_LEN {
            panic_with_error!(&env, Error::NameTooLong);
        }

        let id = next_id(&env, Key::PlanCount);
        let plan = Plan {
            id,
            merchant: merchant.clone(),
            token: token.clone(),
            amount,
            period,
            trial,
            name,
            active: true,
            subscribers: 0,
            created_at: env.ledger().timestamp(),
        };
        save(&env, &Key::Plan(id), &plan);
        push_index(&env, Key::MerchantPlans(merchant.clone()), id);

        PlanCreated {
            plan_id: id,
            merchant,
            token,
            amount,
            period,
        }
        .publish(&env);
        id
    }

    /// Pause or resume a plan. While paused, nobody can subscribe and no charges go through.
    pub fn set_plan_active(env: Env, plan_id: u64, active: bool) {
        let mut plan = load_plan(&env, plan_id);
        plan.merchant.require_auth();
        plan.active = active;
        save(&env, &Key::Plan(plan_id), &plan);
        PlanUpdated { plan_id, active }.publish(&env);
    }

    // ---------------------------------------------------------------- subscribers

    /// Subscribe to a plan for at most `max_periods` charges.
    ///
    /// Raises this contract's allowance on the subscriber's tokens by exactly
    /// `amount * max_periods`. Unless the plan has a trial, the first period is
    /// charged in the same transaction.
    pub fn subscribe(env: Env, subscriber: Address, plan_id: u64, max_periods: u32) -> u64 {
        subscriber.require_auth();
        let mut plan = load_plan(&env, plan_id);
        if !plan.active {
            panic_with_error!(&env, Error::PlanInactive);
        }
        if max_periods == 0 || max_periods > MAX_PERIODS {
            panic_with_error!(&env, Error::InvalidMaxPeriods);
        }
        if subscriber == plan.merchant {
            panic_with_error!(&env, Error::SelfSubscribe);
        }
        let cap = plan
            .amount
            .checked_mul(max_periods as i128)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));

        let me = env.current_contract_address();
        let tok = token::Client::new(&env, &plan.token);
        let current = tok.allowance(&subscriber, &me);
        let total = current
            .checked_add(cap)
            .unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));
        tok.approve(&subscriber, &me, &total, &allowance_expiry(&env));

        let now = env.ledger().timestamp();
        let id = next_id(&env, Key::SubCount);
        let mut sub = Subscription {
            id,
            plan_id,
            subscriber: subscriber.clone(),
            next_due: now + plan.trial,
            max_periods,
            periods_paid: 0,
            total_paid: 0,
            status: Status::Active,
            created_at: now,
        };
        plan.subscribers += 1;
        push_index(&env, Key::SubscriberSubs(subscriber.clone()), id);

        Subscribed {
            sub_id: id,
            plan_id,
            subscriber,
            max_periods,
        }
        .publish(&env);

        if plan.trial == 0 {
            charge(&env, &mut plan, &mut sub, now);
        }
        save(&env, &Key::Plan(plan_id), &plan);
        save(&env, &Key::Sub(id), &sub);
        id
    }

    /// Stop a subscription. The subscriber or the plan's merchant may cancel.
    ///
    /// When the subscriber cancels, the unused part of the allowance is also
    /// handed back. Either way the contract will never charge it again.
    pub fn cancel(env: Env, caller: Address, sub_id: u64) {
        caller.require_auth();
        let mut sub = load_sub(&env, sub_id);
        let mut plan = load_plan(&env, sub.plan_id);
        if caller != sub.subscriber && caller != plan.merchant {
            panic_with_error!(&env, Error::NotAuthorized);
        }
        if sub.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }

        if caller == sub.subscriber {
            let unused = plan.amount * (sub.max_periods - sub.periods_paid) as i128;
            let me = env.current_contract_address();
            let tok = token::Client::new(&env, &plan.token);
            let current = tok.allowance(&sub.subscriber, &me);
            let left = if current > unused {
                current - unused
            } else {
                0
            };
            tok.approve(&sub.subscriber, &me, &left, &allowance_expiry(&env));
        }

        sub.status = Status::Cancelled;
        plan.subscribers = plan.subscribers.saturating_sub(1);
        save(&env, &Key::Sub(sub_id), &sub);
        save(&env, &Key::Plan(plan.id), &plan);
        Cancelled { sub_id, by: caller }.publish(&env);
    }

    /// Refresh the allowance for what a subscription still has left, for example
    /// after the token's allowance expired on a long-running plan.
    pub fn renew_allowance(env: Env, sub_id: u64) {
        let sub = load_sub(&env, sub_id);
        sub.subscriber.require_auth();
        if sub.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let plan = load_plan(&env, sub.plan_id);
        let needed = plan.amount * (sub.max_periods - sub.periods_paid) as i128;
        let me = env.current_contract_address();
        let tok = token::Client::new(&env, &plan.token);
        let current = tok.allowance(&sub.subscriber, &me);
        if current < needed {
            tok.approve(&sub.subscriber, &me, &needed, &allowance_expiry(&env));
        }
    }

    // --------------------------------------------------------------- collections

    /// Charge one period if it is due. Anyone may call it; funds only ever move
    /// from the subscriber to the plan's merchant. Returns the amount charged.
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
        save(&env, &Key::Sub(sub_id), &sub);
        if sub.status == Status::Completed {
            save(&env, &Key::Plan(plan.id), &plan);
        }
        plan.amount
    }

    // --------------------------------------------------------------------- views

    pub fn plan(env: Env, plan_id: u64) -> Plan {
        load_plan(&env, plan_id)
    }

    pub fn subscription(env: Env, sub_id: u64) -> Subscription {
        load_sub(&env, sub_id)
    }

    pub fn plan_count(env: Env) -> u64 {
        env.storage().instance().get(&Key::PlanCount).unwrap_or(0)
    }

    pub fn sub_count(env: Env) -> u64 {
        env.storage().instance().get(&Key::SubCount).unwrap_or(0)
    }

    pub fn plans_of(env: Env, merchant: Address) -> Vec<u64> {
        read_index(&env, Key::MerchantPlans(merchant))
    }

    pub fn subs_of(env: Env, subscriber: Address) -> Vec<u64> {
        read_index(&env, Key::SubscriberSubs(subscriber))
    }

    /// True when [`Tab::collect`] would succeed right now (ignoring the
    /// subscriber's balance).
    pub fn is_due(env: Env, sub_id: u64) -> bool {
        let sub = load_sub(&env, sub_id);
        let plan = load_plan(&env, sub.plan_id);
        sub.status == Status::Active && plan.active && env.ledger().timestamp() >= sub.next_due
    }
}

// ------------------------------------------------------------------- internals

/// Pull one period and move `next_due` forward past `now`, skipping (never
/// billing) any periods that were missed.
fn charge(env: &Env, plan: &mut Plan, sub: &mut Subscription, now: u64) {
    let me = env.current_contract_address();
    token::Client::new(env, &plan.token).transfer_from(
        &me,
        &sub.subscriber,
        &plan.merchant,
        &plan.amount,
    );

    sub.periods_paid += 1;
    sub.total_paid += plan.amount;
    let behind = (now - sub.next_due) / plan.period;
    sub.next_due += (behind + 1) * plan.period;
    if sub.periods_paid >= sub.max_periods {
        sub.status = Status::Completed;
        plan.subscribers = plan.subscribers.saturating_sub(1);
    }

    Charged {
        sub_id: sub.id,
        plan_id: plan.id,
        amount: plan.amount,
        period: sub.periods_paid,
        next_due: sub.next_due,
    }
    .publish(env);
}

/// Expiry ledger for the allowances Tab sets.
///
/// The subscriber signs the nested `approve` call including this argument, so it
/// must come out the same at simulation and at execution a few ledgers later.
/// Rounding down to a whole day of ledgers keeps it stable (and still within the
/// network's maximum TTL). `renew_allowance` refreshes it on long plans.
fn allowance_expiry(env: &Env) -> u32 {
    let max = env.ledger().sequence() + env.storage().max_ttl();
    max - max % DAY_LEDGERS
}

fn next_id(env: &Env, key: Key) -> u64 {
    let store = env.storage().instance();
    let id: u64 = store.get(&key).unwrap_or(0) + 1;
    store.set(&key, &id);
    store.extend_ttl(BUMP_THRESHOLD, EXTEND_TO);
    id
}

fn save<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V) {
    let store = env.storage().persistent();
    store.set(key, value);
    store.extend_ttl(key, BUMP_THRESHOLD, EXTEND_TO);
}

fn load_plan(env: &Env, id: u64) -> Plan {
    env.storage()
        .persistent()
        .get(&Key::Plan(id))
        .unwrap_or_else(|| panic_with_error!(env, Error::PlanNotFound))
}

fn load_sub(env: &Env, id: u64) -> Subscription {
    env.storage()
        .persistent()
        .get(&Key::Sub(id))
        .unwrap_or_else(|| panic_with_error!(env, Error::SubNotFound))
}

fn read_index(env: &Env, key: Key) -> Vec<u64> {
    env.storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env))
}

fn push_index(env: &Env, key: Key, id: u64) {
    let mut ids = read_index(env, key.clone());
    if ids.len() >= MAX_INDEX {
        panic_with_error!(env, Error::IndexFull);
    }
    ids.push_back(id);
    save(env, &key, &ids);
}

mod test;
