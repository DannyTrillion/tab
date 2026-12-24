import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Addr, Count, Countdown, Mark, Skeleton, Tube } from "../components/kit";
import {
  ACTIVE,
  Activity,
  EmptyNote,
  Head,
  Panel,
  Pill,
  Segmented,
  Tile,
  Tiles,
  ease,
  fmt,
  leftOn,
  statusOf,
  useActAs,
  useMyTabs,
  xlm,
  type MyRow,
} from "../components/app";
import { useTx } from "../components/tx";
import { PlanCard } from "./Plans";
import { tab } from "../lib/chain";
import { XLM_SAC, isListed } from "../lib/config";
import { amount, date, period } from "../lib/format";
import { useNow } from "../lib/hooks";
import { useLive } from "../lib/live";
import { href } from "../lib/router";
import { useWallet } from "../lib/wallet";

type Filter = "active" | "ended" | "all";

export function Me() {
  useActAs("customer");
  const w = useWallet();
  const now = useNow();
  const { loaded, rows, active, spent, exposure, next, events } = useMyTabs(w.address);
  const [f, setF] = useState<Filter>("all");

  const ended = rows.filter((r) => Number(r.sub.status) !== ACTIVE);
  // Running tabs first, newest first within each group.
  const all = [...active, ...ended];
  const shown = f === "active" ? active : f === "ended" ? ended : all;

  return (
    <div className="space-y-6">
      <Head
        eyebrow="Subscribe"
        title="My tabs"
        sub="Everything you've agreed to pay, and the most each one can still take. Cancel any tab and its unused allowance is released in the same transaction."
        actions={
          <a href={href("plans")} className="btn-ink h-11 px-5">
            Browse plans <ArrowRight className="size-4" />
          </a>
        }
      />

      <Tiles>
        <Tile label="Active tabs" hint="subscriptions running">
          {loaded ? <Count value={active.length} /> : "…"}
        </Tile>
        <Tile label="Paid so far" hint="XLM, all tabs">
          {loaded ? <Count value={xlm(spent)} format={fmt} /> : "…"}
        </Tile>
        <Tile label="Most still payable" hint="what's left on every cap" accent>
          {loaded ? <Count value={xlm(exposure)} format={fmt} /> : "…"}
        </Tile>
        <Tile label="Next charge" hint={next ? date(next) : "nothing scheduled"}>
          {next ? <Countdown to={next} /> : "—"}
        </Tile>
      </Tiles>

      {!loaded ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-[330px] rounded-[28px]" />
          <Skeleton className="h-[330px] rounded-[28px]" />
        </div>
      ) : rows.length === 0 ? (
        <FirstTab />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <Segmented
              id="tabs"
              value={f}
              onChange={setF}
              options={[
                { value: "all", label: "All", count: rows.length },
                { value: "active", label: "Running", count: active.length },
                { value: "ended", label: "Ended", count: ended.length },
              ]}
            />
            {shown.length === 0 ? (
              <EmptyNote title={f === "active" ? "No active tabs" : "Nothing has ended yet"}>
                {f === "active" ? "Every tab you opened has been cancelled or reached its cap." : "Cancelled tabs and tabs that reached their cap show up here."}
              </EmptyNote>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <AnimatePresence initial={false}>
                  {shown.map((r, i) => (
                    <TabCard key={r.sub.id.toString()} row={r} i={i} now={now} />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
          <div className="space-y-5">
            <AllowancePanel rows={rows} exposure={exposure} />
            <Activity events={events} />
          </div>
        </div>
      )}
    </div>
  );
}

/** No tabs yet: put real plans right here instead of a dead end. */
function FirstTab() {
  const { plans } = useLive();
  const picks = useMemo(
    () =>
      plans
        .filter((p) => isListed(p) && p.active)
        .sort((a, b) => Number(Number(b.period) <= 300) - Number(Number(a.period) <= 300) || b.subscribers - a.subscribers)
        .slice(0, 3),
    [plans],
  );
  return (
    <div className="space-y-5">
      <EmptyNote
        title="No tabs yet"
        action={
          <a className="btn-line h-10 px-4" href={href("plans")}>
            See every plan <ArrowRight className="size-4" />
          </a>
        }
      >
        Subscribe to a plan and it shows up here, with its cap, what it has taken and when it charges next. The live demo charges every minute, so you can watch it work.
      </EmptyNote>
      {picks.length > 0 && (
        <>
          <h2 className="pt-2 text-[16px] font-semibold tracking-[-0.01em]">Start with one of these</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {picks.map((p, i) => (
              <PlanCard key={p.id.toString()} plan={p} i={i} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** How much XLM this account has approved to the contract, against what its tabs still need. */
function AllowancePanel({ rows, exposure }: { rows: MyRow[]; exposure: bigint }) {
  const approved = rows.find((r) => r.plan.token === XLM_SAC)?.allowance ?? 0n;
  const short = approved < exposure;
  const pct = exposure > 0n ? Math.min(100, (Number(approved) / Number(exposure)) * 100) : 0;
  return (
    <Panel title="Allowance" action={<span className="text-[12px] text-mute">XLM, live</span>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[18px] bg-black/25 px-4 py-3 ring-1 ring-white/[0.06]">
          <div className="text-[12px] text-mute">Approved to Tab</div>
          <div className="display mt-1 text-[26px] leading-none">{fmt(xlm(approved))}</div>
        </div>
        <div className="rounded-[18px] bg-black/25 px-4 py-3 ring-1 ring-white/[0.06]">
          <div className="text-[12px] text-mute">Your tabs still need</div>
          <div className="display mt-1 text-[26px] leading-none">{fmt(xlm(exposure))}</div>
        </div>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div className={`h-full rounded-full ${short ? "bg-coral" : "bg-lime"}`} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease }} />
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-mute">
        {short
          ? "The allowance is below what your tabs need, so some charges would fail. Renew on the tab that needs it."
          : "Each tab approves exactly its cap. The contract can never move more than this, and cancelling gives the unused part back."}
      </p>
    </Panel>
  );
}

function TabCard({ row: r, i, now }: { row: MyRow; i: number; now: number }) {
  const run = useTx();
  const [confirm, setConfirm] = useState(false);
  const st = Number(r.sub.status);
  const isActive = st === ACTIVE;
  const left = leftOn(r);
  const due = isActive && now >= Number(r.sub.next_due);

  return (
    <motion.article
      data-tab
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ delay: Math.min(i, 6) * 0.05, duration: 0.45, ease }}
      className={`tab-glass rounded-[28px] ${isActive ? "" : "opacity-70"}`}
    >
      <div className="relative z-10 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Mark seed={r.plan.merchant} size={40} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15.5px] font-medium">{r.plan.name}</div>
            <div className="num truncate text-[11.5px] text-mute">
              tab #{r.sub.id.toString()} · {amount(r.plan.amount, r.plan.token)} / {period(r.plan.period)}
            </div>
          </div>
          {st === 1 ? <Pill tone="coral">Cancelled</Pill> : st === 2 ? <Pill tone="plain">Completed</Pill> : due ? <Pill tone="lime">Due</Pill> : <Pill tone="lime">Active</Pill>}
        </div>

        <div className="mt-6 flex items-baseline justify-between gap-3">
          <span className="display text-[44px] leading-none">
            <span className="num">
              {r.sub.periods_paid}/{r.sub.max_periods}
            </span>
          </span>
          <span className="text-[12.5px] text-mute">payments made</span>
        </div>
        <Tube paid={r.sub.periods_paid} max={r.sub.max_periods} status={statusOf(st)} className="mt-3" />

        <dl className="mt-5 grid grid-cols-3 gap-2 text-[12px]">
          <Stat k="Paid" v={amount(r.sub.total_paid, r.plan.token)} />
          <Stat k="Next charge" v={isActive ? due ? "due now" : <Countdown to={Number(r.sub.next_due)} /> : "none"} />
          <Stat k="Can still take" v={isActive ? amount(left, r.plan.token) : "0"} lime={isActive} />
        </dl>

        <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-mute">
          <span>Merchant</span>
          <Addr value={r.plan.merchant} />
        </div>

        {isActive && (
          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <div className="flex flex-wrap gap-2">
              {confirm ? (
                <>
                  <button
                    className="btn-signal h-10 flex-1"
                    onClick={async () => {
                      setConfirm(false);
                      await run(`Cancel ${r.plan.name}`, (s) => tab.cancel(s, r.sub.id));
                    }}
                  >
                    Confirm cancel
                  </button>
                  <button className="btn-line h-10 px-4" onClick={() => setConfirm(false)}>
                    Keep it
                  </button>
                </>
              ) : (
                <button className="btn-line h-10 flex-1" onClick={() => setConfirm(true)}>
                  Cancel
                </button>
              )}
              {r.allowance < left && !confirm && (
                <button
                  className="btn-line h-10 px-4"
                  title="The token allowance expired or was changed elsewhere. Restore exactly what this tab still needs."
                  onClick={() => void run(`Renew allowance for ${r.plan.name}`, (s) => tab.renew(s, r.sub.id))}
                >
                  Renew allowance
                </button>
              )}
            </div>
            <div className="mt-2.5 text-[12px] text-mute">Cancelling releases the unused {amount(left, r.plan.token)} at once.</div>
          </div>
        )}
      </div>
    </motion.article>
  );
}

function Stat({ k, v, lime = false }: { k: string; v: ReactNode; lime?: boolean }) {
  return (
    <div className="rounded-[14px] bg-black/25 px-3 py-2.5 ring-1 ring-white/[0.05]">
      <dt className="text-mute">{k}</dt>
      <dd className={`num mt-1 truncate text-[13px] ${lime ? "text-lime" : "text-ink"}`}>{v}</dd>
    </div>
  );
}
