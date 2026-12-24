import { motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Plus, Search } from "lucide-react";
import { Mark, Skeleton } from "../components/kit";
import { EmptyNote, Head, Pill, Segmented, ease } from "../components/app";
import type { Plan } from "../lib/chain";
import { EXPLORER, TAB_CONTRACT, isListed } from "../lib/config";
import { amount, period, short, span } from "../lib/format";
import { useLive } from "../lib/live";
import { href } from "../lib/router";

/** The cap a checkout suggests first; used to show the worst case on each card. */
const SAMPLE_CAP = 6;

/**
 * A plan as a glass price card. The whole card opens checkout. `footer` replaces the
 * default call to action, which the Merchant desk uses for its own controls.
 */
export function PlanCard({ plan, i = 0, footer }: { plan: Plan; i?: number; footer?: ReactNode }) {
  const trial = Number(plan.trial) > 0;
  const worst = plan.amount * BigInt(SAMPLE_CAP);
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 10) * 0.04, duration: 0.5, ease }}
      className="h-full"
    >
      <div className={`tab-glass group flex h-full flex-col rounded-[26px] transition duration-300 hover:-translate-y-1 ${plan.active ? "" : "opacity-60"}`}>
        <a href={href(`pay/${plan.id}`)} className="relative z-10 flex flex-1 flex-col p-5 pb-4">
          <div className="flex items-start gap-3">
            <Mark seed={plan.merchant} size={40} />
            <div className="min-w-0 flex-1">
              <div className="line-clamp-2 text-[15.5px] leading-snug font-medium text-ink">{plan.name}</div>
              <div className="num truncate text-[11.5px] text-mute">
                #{plan.id.toString()} · {short(plan.merchant)}
              </div>
            </div>
            {!plan.active ? <Pill tone="plain">Paused</Pill> : trial ? <Pill tone="lime">{span(plan.trial)} free</Pill> : null}
          </div>

          <div className="mt-7 flex items-baseline gap-2">
            <span className="display text-[44px] leading-none">{amount(plan.amount, plan.token)}</span>
            <span className="text-[14px] text-mute">/ {period(plan.period)}</span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 rounded-[14px] bg-black/25 px-3.5 py-2.5 text-[12.5px] ring-1 ring-white/[0.05]">
            <span className="truncate text-mute">With a {SAMPLE_CAP}-payment cap</span>
            <span className="num shrink-0 whitespace-nowrap text-ink-2">max {amount(worst, plan.token)}</span>
          </div>
        </a>
        <div className="relative z-10 mx-5 flex items-center justify-between gap-3 border-t border-white/[0.07] py-3.5 text-[12.5px]">
          {footer ?? (
            <>
              <span className="text-mute">
                <span className="num text-ink-2">{plan.subscribers}</span> {plan.subscribers === 1 ? "subscriber" : "subscribers"}
              </span>
              <a href={href(`pay/${plan.id}`)} className="flex items-center gap-1.5 font-medium text-ink-2 transition group-hover:text-lime">
                Subscribe <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
              </a>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}

type Filter = "all" | "monthly" | "weekly" | "trial" | "demo";

const DAY = 86_400;
const match: Record<Filter, (p: Plan) => boolean> = {
  all: () => true,
  monthly: (p) => Number(p.period) >= 28 * DAY,
  weekly: (p) => Number(p.period) >= DAY && Number(p.period) < 28 * DAY,
  trial: (p) => Number(p.trial) > 0,
  demo: (p) => Number(p.period) <= 300,
};

export function Plans() {
  const { plans, ready } = useLive();
  const [f, setF] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const listed = useMemo(() => plans.filter(isListed), [plans]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return listed
      .filter(match[f])
      .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.merchant.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.active) - Number(a.active) || b.subscribers - a.subscribers || Number(b.id - a.id));
  }, [listed, f, q]);

  const options: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: listed.length },
    { value: "monthly", label: "Monthly & yearly", count: listed.filter(match.monthly).length },
    { value: "weekly", label: "Daily & weekly", count: listed.filter(match.weekly).length },
    { value: "trial", label: "Free trial", count: listed.filter(match.trial).length },
    { value: "demo", label: "Live demos", count: listed.filter(match.demo).length },
  ];

  return (
    <div className="space-y-6">
      <Head
        eyebrow="Subscribe"
        title="Plans"
        sub="Every offer on the contract right now. Open one, choose how many payments you'll allow, and subscribe with one signature. Live demos charge every minute so you can watch it happen."
        actions={
          <a className="btn-line h-11 px-5" href={href("merchant")}>
            <Plus className="size-4" /> Publish a plan
          </a>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented id="plans" value={f} onChange={setF} options={options} />
        <label className="flex h-10 w-full items-center gap-2 rounded-full bg-black/30 px-4 ring-1 ring-white/[0.07] transition focus-within:ring-white/20 sm:w-72">
          <Search className="size-4 shrink-0 text-mute" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search plans or merchants"
            className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-faint"
          />
        </label>
      </div>

      {!ready ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-[248px] rounded-[26px]" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyNote
          title={listed.length ? "Nothing matches" : "No plans yet"}
          action={
            listed.length ? (
              <button
                className="btn-line h-10 px-4"
                onClick={() => {
                  setF("all");
                  setQ("");
                }}
              >
                Clear filters
              </button>
            ) : (
              <a className="btn-ink h-11 px-5" href={href("merchant")}>
                Publish the first one <ArrowRight className="size-4" />
              </a>
            )
          }
        >
          {listed.length ? "Try another filter or search." : "Publish a plan from the Merchant desk. A one-minute period lets you watch charges arrive live."}
        </EmptyNote>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((p, i) => (
            <PlanCard key={p.id.toString()} plan={p} i={i} />
          ))}
        </div>
      )}

      <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-faint">
        Read straight from the contract. Plans made by our own development tests are left out of this list.
        <a href={`${EXPLORER}/contract/${TAB_CONTRACT}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-mute transition hover:text-ink">
          See the contract <ArrowUpRight className="size-3" />
        </a>
      </p>
    </div>
  );
}
