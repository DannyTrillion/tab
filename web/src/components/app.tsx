/** Building blocks shared by every screen inside the app shell. */
import { motion } from "motion/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, Copy, Droplets } from "lucide-react";
import { Glass } from "./Glass";
import { Addr, Countdown, EVENT_LABEL, Mark, Tube, eventText } from "./kit";
import { useTx } from "./tx";
import { allowance, tab, type Plan, type Subscription, type TabEvent } from "../lib/chain";
import { EXPLORER, XLM_SAC } from "../lib/config";
import { amount, period, relative } from "../lib/format";
import { useAsync, useNow } from "../lib/hooks";
import { useLive } from "../lib/live";
import { href } from "../lib/router";
import { useWallet } from "../lib/wallet";

export const ease = [0.2, 0.7, 0.2, 1] as const;
export const ACTIVE = 0;
export type Row = { sub: Subscription; plan: Plan };
export type MyRow = Row & { allowance: bigint };
export const xlm = (raw: bigint) => Number(raw) / 1e7;
export const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const statusOf = (st: number) => (st === ACTIVE ? "active" : st === 1 ? "cancelled" : "completed");
export const leftOn = (r: Row) => r.plan.amount * BigInt(r.sub.max_periods - r.sub.periods_paid);

// ── Data hooks ───────────────────────────────────────────────────────────────

/**
 * Pages that belong to one side switch the demo account to that side on arrival,
 * so the Merchant desk never opens as the customer. A connected wallet is left alone.
 */
/** A page that belongs to one side switches to it on arrival (the account stays as it is). */
export function useActAs(side: "merchant" | "customer") {
  const w = useWallet();
  useEffect(() => {
    const want = side === "merchant" ? "sell" : "subscribe";
    if (w.side !== want) w.setSide(want);
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** The signed-in account's own tabs, with the token allowance each one can draw on. */
export function useMyTabs(me: string | null) {
  const live = useLive();
  const w = useWallet();
  const { data } = useAsync(
    async (): Promise<MyRow[]> => {
      if (!me) return [];
      const ids = await tab.subsOf(me);
      const rows = await Promise.all(
        [...ids].reverse().map(async (id) => {
          const sub = await tab.subscription(id);
          const plan = live.planById.get(sub.plan_id.toString()) ?? (await tab.plan(sub.plan_id));
          return { sub, plan };
        }),
      );
      const tokens = [...new Set(rows.map((r) => r.plan.token))];
      const allow = new Map(await Promise.all(tokens.map(async (t) => [t, await allowance(t, me)] as const)));
      return rows.map((r) => ({ ...r, allowance: allow.get(r.plan.token) ?? 0n }));
    },
    // Re-read whenever the live store sees new subscriptions or events.
    [me, w.funded, live.counts.subs, live.events.length],
    10000,
  );
  const rows = data ?? [];
  const active = rows.filter((r) => Number(r.sub.status) === ACTIVE);
  const xlmRows = (rs: MyRow[]) => rs.filter((r) => r.plan.token === XLM_SAC);
  const spent = xlmRows(rows).reduce((a, r) => a + r.sub.total_paid, 0n);
  const exposure = xlmRows(active).reduce((a, r) => a + leftOn(r), 0n);
  const next = active.length ? Math.min(...active.map((r) => Number(r.sub.next_due))) : null;
  const ids = new Set(rows.map((r) => r.sub.id.toString()));
  const events = live.events.filter(
    (e) => (e.kind === "subscribed" && e.subscriber === me) || ((e.kind === "charged" || e.kind === "cancelled") && ids.has(e.subId.toString())),
  );
  return { loaded: !!data, rows, active, spent, exposure, next, events };
}

/** A merchant's plans and every tab opened on them. */
export function useBook(me: string | null) {
  const live = useLive();
  const now = useNow();
  const plans = useMemo(() => live.plans.filter((p) => p.merchant === me), [live.plans, me]);
  const mine = useMemo(() => new Set(plans.map((p) => p.id.toString())), [plans]);
  const rows: Row[] = useMemo(
    () =>
      live.subs.flatMap((sub) => {
        const plan = live.planById.get(sub.plan_id.toString());
        return plan && mine.has(plan.id.toString()) ? [{ sub, plan }] : [];
      }),
    [live.subs, live.planById, mine],
  );
  const isDue = (r: Row) => Number(r.sub.status) === ACTIVE && r.plan.active && now >= Number(r.sub.next_due);
  const due = rows.filter(isDue);
  const active = rows.filter((r) => Number(r.sub.status) === ACTIVE);
  const collected = rows.filter((r) => r.plan.token === XLM_SAC).reduce((a, r) => a + r.sub.total_paid, 0n);
  const upcoming = active.filter((r) => !isDue(r)).sort((a, b) => Number(a.sub.next_due) - Number(b.sub.next_due));
  const events = live.events.filter(
    (e) => ("planId" in e && mine.has(e.planId.toString())) || (e.kind === "cancelled" && rows.some((r) => r.sub.id === e.subId)),
  );
  return { ready: live.ready, plans, rows, due, active, collected, upcoming, events, isDue };
}

// ── Controls ─────────────────────────────────────────────────────────────────

/** A glass segmented control. Each instance needs its own `id` for the sliding pill. */
export function Segmented<T extends string>({
  id,
  value,
  onChange,
  options,
  className = "",
}: {
  id: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  className?: string;
}) {
  return (
    <div className={`scrollbar-none flex max-w-full overflow-x-auto rounded-full bg-black/30 p-1 ring-1 ring-white/[0.07] ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={`relative shrink-0 rounded-full px-4 py-1.5 text-[13px] transition ${on ? "text-ink" : "text-mute hover:text-ink"}`}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-full bg-white/[0.11] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">
              {o.label}
              {o.count !== undefined && <span className={`num ml-1.5 text-[11.5px] ${on ? "text-lime" : "text-faint"}`}>{o.count}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A status pill. The exact label text matters: the browser test reads it. */
export function Pill({ tone, children }: { tone: "lime" | "coral" | "plain"; children: ReactNode }) {
  const c = {
    lime: "bg-lime/12 text-lime ring-lime/30",
    coral: "bg-coral/12 text-coral ring-coral/30",
    plain: "bg-white/[0.06] text-ink-2 ring-white/10",
  }[tone];
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11.5px] font-medium ring-1 ${c}`}>{children}</span>;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5
    ? "Good night"
    : h < 12
      ? "Good morning"
      : h < 18
        ? "Good afternoon"
        : "Good evening";
}


export function Head({ title, eyebrow, sub, actions }: { title: string; eyebrow?: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-5 pb-2">
      <div className="max-w-2xl">
        <div className="text-[14px] text-mute">{eyebrow ?? greeting()}</div>
        <h1 className="display mt-1 text-[clamp(2.2rem,3.6vw,3.2rem)]">{title}</h1>
        {sub && <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** Charges per hour over the last 24 hours, from real contract events. */
export function PaymentsChart({
  events,
  title,
}: {
  events: TabEvent[];
  title: string;
}) {
  const now = useNow();
  const { planById } = useLive();
  const charges = events.filter(
    (e): e is Extract<TabEvent, { kind: "charged" }> => e.kind === "charged",
  );
  const N = 24;
  const bins = Array.from({ length: N }, () => ({ n: 0, xlm: 0 }));
  for (const c of charges) {
    const h = Math.floor((now - c.at) / 3600);
    if (h < 0 || h >= N) continue;
    const b = bins[N - 1 - h];
    b.n++;
    if (planById.get(c.planId.toString())?.token === XLM_SAC)
      b.xlm += Number(c.amount) / 1e7;
  }
  const total = bins.reduce((a, b) => a + b.xlm, 0);
  const max = Math.max(1, ...bins.map((b) => b.xlm));
  return (
    <Panel
      title={title}
      action={<span className="text-[12px] text-mute">last 24 hours</span>}
    >
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="display text-[40px] leading-none">
            <span className="num">{fmt(total)}</span>{" "}
            <span className="text-[17px] font-medium tracking-normal text-mute">
              XLM
            </span>
          </div>
          <div className="mt-1.5 text-[12.5px] text-mute">
            {charges.length} {charges.length === 1 ? "charge" : "charges"}
          </div>
        </div>
      </div>
      <div
        className="mt-6 flex h-[150px] items-end gap-[5px]"
        role="img"
        aria-label="Payments per hour over the last 24 hours"
      >
        {bins.map((b, i) => (
          <div
            key={i}
            className="group relative flex h-full flex-1 items-end"
            title={`${b.n} charge${b.n === 1 ? "" : "s"} · ${fmt(b.xlm)} XLM`}
          >
            <motion.div
              initial={{ height: 0 }}
              animate={{
                height: b.xlm ? `${Math.max(6, (b.xlm / max) * 100)}%` : "3px",
              }}
              transition={{ delay: i * 0.012, duration: 0.6, ease }}
              className={`w-full rounded-[6px] ${b.xlm ? "bg-gradient-to-b from-[#e4ff8f] to-[#9ed418] shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]" : "bg-white/[0.07]"} transition group-hover:brightness-110`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex justify-between text-[11.5px] text-faint">
        <span>24h ago</span>
        <span>12h</span>
        <span>now</span>
      </div>
    </Panel>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────

export function Tiles({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
  );
}

export function Tile({
  label,
  hint,
  accent = false,
  children,
}: {
  label: string;
  hint?: ReactNode;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="tab-glass rounded-[24px] px-5 py-4">
      <div className="relative z-10">
        <div className="text-[12.5px] text-mute">{label}</div>
        <div
          className={`display mt-2 text-[28px] leading-none sm:text-[34px] ${accent ? "text-lime" : ""}`}
        >
          {children}
        </div>
        {hint && (
          <div className="mt-2 truncate text-[12px] text-mute">{hint}</div>
        )}
      </div>
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Glass
      radius={30}
      bezel={26}
      strength={36}
      className={`p-5 sm:p-6 ${className}`}
    >
      <div className="relative z-10">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">
            {title}
          </h2>
          {action}
        </div>
        {children}
      </div>
    </Glass>
  );
}

export function EmptyNote({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[22px] bg-black/20 px-6 py-10 text-center ring-1 ring-white/[0.06]">
      <Tube paid={0} max={6} className="mx-auto mb-6 w-40" />
      <div className="text-[16px] font-medium">{title}</div>
      <p className="mx-auto mt-1.5 max-w-sm text-[13.5px] text-mute">
        {children}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Account() {
  const w = useWallet();
  const label =
    w.role === "wallet"
      ? "Your wallet"
      : w.role === "merchant"
        ? "Demo merchant"
        : "Demo customer";
  return (
    <Panel title="Account">
      <div className="flex items-center gap-3">
        {w.address && <Mark seed={w.address} size={40} />}
        <div className="min-w-0 leading-tight">
          <div className="text-[14px]">{label}</div>
          {w.address && <Addr value={w.address} />}
        </div>
      </div>
      <div className="mt-5 flex items-end justify-between rounded-[20px] bg-black/25 px-4 py-3.5 ring-1 ring-white/[0.06]">
        <div>
          <div className="text-[12.5px] text-mute">Balance</div>
          <div className="display mt-1 text-[28px] leading-none">
            {w.xlm === null ? (
              "…"
            ) : (
              <>
                {fmt(xlm(w.xlm))}{" "}
                <span className="text-[15px] font-medium tracking-normal text-mute">
                  XLM
                </span>
              </>
            )}
          </div>
        </div>
        <a className="btn-line h-9 px-3.5 text-[12.5px]" href={href("faucet")} title="Free testnet XLM">
          <Droplets className="size-3.5" /> {w.funded === false ? "Fund" : "Get test XLM"}
        </a>
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-mute">
        {w.role === "wallet"
          ? "Signing with your connected wallet on Stellar testnet."
          : w.side === "sell" ? "The demo merchant, kept in this browser. Switch to Subscribe to pay with the demo customer." : "The demo customer, kept in this browser. Switch to Sell to publish plans as the demo merchant."}
      </p>
    </Panel>
  );
}

export function Activity({ events }: { events: TabEvent[] }) {
  const { planById } = useLive();
  const now = useNow();
  return (
    <Panel
      title="Activity"
      action={<span className="text-[12px] text-mute">last 24h, on chain</span>}
    >
      {events.length === 0 ? (
        <div className="py-6 text-center text-[13px] text-mute">
          Nothing yet for this account.
        </div>
      ) : (
        <ul className="-mx-2">
          {events.slice(0, 7).map((e) => {
            const t = eventText(e, planById);
            const dot =
              e.kind === "charged"
                ? "bg-lime"
                : e.kind === "cancelled"
                  ? "bg-coral"
                  : "bg-white/50";
            return (
              <li key={`${e.tx}-${e.kind}`}>
                <a
                  href={`${EXPLORER}/tx/${e.tx}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center gap-3 rounded-[14px] px-2 py-2.5 transition hover:bg-white/[0.04]"
                >
                  <span className={`size-2 shrink-0 rounded-full ${dot}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                      <span className="text-ink">{EVENT_LABEL[e.kind]}</span>
                      <span className="num shrink-0 text-[12px] text-ink-2">
                        {t.value}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 text-[12px] text-mute">
                      <span className="truncate">{t.title}</span>
                      <span className="shrink-0">{relative(e.at, now)}</span>
                    </div>
                  </div>
                  <ArrowUpRight className="size-3.5 shrink-0 text-faint transition group-hover:text-ink" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}


export function TabRow({
  row: r,
  now,
  needsRenew,
}: {
  row: Row;
  now: number;
  needsRenew: boolean;
}) {
  const run = useTx();
  const [confirm, setConfirm] = useState(false);
  const st = Number(r.sub.status);
  const isActive = st === ACTIVE;
  const left = r.plan.amount * BigInt(r.sub.max_periods - r.sub.periods_paid);
  const due = isActive && now >= Number(r.sub.next_due);

  return (
    <li
      data-tab
      className={`rounded-[20px] bg-black/20 px-4 py-4 ring-1 ring-white/[0.06] ${isActive ? "" : "opacity-60"}`}
    >
      <div className="flex items-center gap-3">
        <Mark seed={r.plan.merchant} size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[14.5px] font-medium">
              {r.plan.name}
            </span>
            <span className="num shrink-0 text-[12.5px] text-ink-2">
              {r.sub.periods_paid}/{r.sub.max_periods}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 text-[12px] text-mute">
            <span>
              {amount(r.plan.amount, r.plan.token)} / {period(r.plan.period)} ·
              tab #{r.sub.id.toString()}
            </span>
            <span className={st === 1 ? "text-coral" : due ? "text-lime" : ""}>
              {st === 1 ? (
                "Cancelled"
              ) : st === 2 ? (
                "Completed"
              ) : due ? (
                "Due now"
              ) : (
                <>
                  Active · next <Countdown to={Number(r.sub.next_due)} />
                </>
              )}
            </span>
          </div>
        </div>
      </div>
      <Tube
        paid={r.sub.periods_paid}
        max={r.sub.max_periods}
        status={statusOf(st)}
        className="mt-3.5"
      />
      {isActive && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] text-mute">
            Most it can still take{" "}
            <span className="num text-ink">{amount(left, r.plan.token)}</span>
          </span>
          <div className="flex gap-2">
            {needsRenew && !confirm && (
              <button
                className="btn-line h-8 px-3 text-[12px]"
                onClick={() =>
                  void run(`Renew allowance for ${r.plan.name}`, (s) =>
                    tab.renew(s, r.sub.id),
                  )
                }
              >
                Renew allowance
              </button>
            )}
            {confirm ? (
              <>
                <button
                  className="btn-signal h-8 px-3 text-[12px]"
                  onClick={() => {
                    setConfirm(false);
                    void run(`Cancel ${r.plan.name}`, (s) =>
                      tab.cancel(s, r.sub.id),
                    );
                  }}
                >
                  Confirm cancel
                </button>
                <button
                  className="btn-line h-8 px-3 text-[12px]"
                  onClick={() => setConfirm(false)}
                >
                  Keep it
                </button>
              </>
            ) : (
              <button
                className="btn-line h-8 px-3 text-[12px]"
                onClick={() => setConfirm(true)}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}



export function PlanChip({ plan }: { plan: Plan }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}${href(`pay/${plan.id}`)}`;
  return (
    <li
      className={`rounded-[18px] bg-black/20 px-4 py-3.5 ring-1 ring-white/[0.06] ${plan.active ? "" : "opacity-60"}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[14px] font-medium">{plan.name}</span>
        <span className="num shrink-0 text-[12px] text-mute">
          #{plan.id.toString()}
        </span>
      </div>
      <div className="mt-0.5 text-[12.5px] text-mute">
        {amount(plan.amount, plan.token)} / {period(plan.period)} ·{" "}
        {plan.subscribers} active{plan.active ? "" : " · paused"}
      </div>
      <button
        className="mt-3 flex items-center gap-1.5 text-[12.5px] text-ink-2 transition hover:text-ink"
        onClick={() => {
          void navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        }}
      >
        {copied ? (
          <Check className="size-3.5 text-lime" />
        ) : (
          <Copy className="size-3.5" />
        )}{" "}
        {copied ? "Link copied" : "Copy checkout link"}
      </button>
    </li>
  );
}
