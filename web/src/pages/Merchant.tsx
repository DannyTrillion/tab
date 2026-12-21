import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Pause, Play } from "lucide-react";
import { Addr, Count, Countdown, Mark, Skeleton, Tube } from "../components/kit";
import { ACTIVE, EmptyNote, Head, Panel, Pill, Tile, Tiles, ease, fmt, statusOf, useActAs, useBook, xlm, type Row } from "../components/app";
import { useTx } from "../components/tx";
import { PlanCard } from "./Plans";
import { tab, type Plan } from "../lib/chain";
import { PERIODS, XLM_SAC } from "../lib/config";
import { amount, period, short, toRaw, tokenInfo } from "../lib/format";
import { href } from "../lib/router";
import { useWallet } from "../lib/wallet";

type LogLine = { t: number; text: string; tone: "ok" | "info" | "mute" | "refused" };

export function Merchant() {
  useActAs("merchant");
  const w = useWallet();
  const run = useTx();
  const { ready, plans, rows, due, active, collected, isDue } = useBook(w.address);

  // ── In-browser keeper: collect() is open to anyone, so this page can run it. ──
  const [log, setLog] = useState<LogLine[]>([]);
  const push = (text: string, tone: LogLine["tone"] = "mute") => setLog((l) => [...l.slice(-40), { t: Date.now(), text, tone }]);

  const collect = async (r: Row) => {
    push(`collect(sub_id: ${r.sub.id}) · simulating`, "info");
    const res = await run(`Collect tab #${r.sub.id} · ${amount(r.plan.amount, r.plan.token)}`, (s) => tab.collect(s, r.sub.id));
    push(
      res !== undefined ? `tab #${r.sub.id} charged ${amount(r.plan.amount, r.plan.token)} → ${short(r.plan.merchant)}` : `tab #${r.sub.id} refused by the contract`,
      res !== undefined ? "ok" : "refused",
    );
  };

  const [keeper, setKeeper] = useState(false);
  const working = useRef(false);
  useEffect(() => {
    if (!keeper || working.current || due.length === 0 || !w.signer) return;
    working.current = true;
    void (async () => {
      push(`keeper pass: ${due.length} due`);
      for (const r of due) await collect(r);
      working.current = false;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keeper, due.length, w.signer]);

  // Running tabs first, the ones due now at the top.
  const book = [...rows].sort(
    (a, b) =>
      Number(isDue(b)) - Number(isDue(a)) ||
      Number(Number(b.sub.status) === ACTIVE) - Number(Number(a.sub.status) === ACTIVE) ||
      Number(a.sub.next_due) - Number(b.sub.next_due),
  );

  return (
    <div className="space-y-6">
      <Head
        eyebrow="Sell"
        title="Merchant desk"
        sub="Publish a plan, share its checkout link, and collect when each period comes round. The contract decides whether money moves."
        actions={
          <>
            <button
              className="btn-line h-11 px-5"
              onClick={() => {
                setKeeper((k) => !k);
                push(keeper ? "auto-collect stopped" : "auto-collect started · watching for due tabs", "info");
              }}
            >
              <span className={`size-2 rounded-full ${keeper ? "animate-pulse bg-lime" : "bg-faint"}`} />
              Auto-collect {keeper ? "on" : "off"}
            </button>
            <button
              className="btn-ink h-11 px-5"
              disabled={!due.length || !w.signer}
              onClick={async () => {
                for (const r of due) await collect(r);
              }}
            >
              Collect {due.length || ""} due
            </button>
          </>
        }
      />

      {w.role === "customer" && (
        <div className="rounded-[18px] bg-lime/[0.07] px-4 py-3 text-[13.5px] text-ink-2 ring-1 ring-lime/20">
          You're acting as the demo <b className="text-ink">subscriber</b>. Switch to <b className="text-ink">Merchant</b> under Acting as, so plans and payments come from separate accounts.
        </div>
      )}

      <Tiles>
        <Tile label="Plans" hint={`${plans.filter((p) => p.active).length} taking subscribers`}>
          {ready ? <Count value={plans.length} /> : "…"}
        </Tile>
        <Tile label="Active subscribers" hint={`${rows.length} tabs opened in total`}>
          {ready ? <Count value={active.length} /> : "…"}
        </Tile>
        <Tile label="Due now" hint={due.length ? "ready to collect" : "nothing waiting"} accent={due.length > 0}>
          {ready ? <Count value={due.length} /> : "…"}
        </Tile>
        <Tile label="Collected" hint="XLM, all time">
          {ready ? <Count value={xlm(collected)} format={fmt} /> : "…"}
        </Tile>
      </Tiles>

      <div className="grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-24">
          <Composer />
        </div>

        <div className="space-y-5">
          <Panel title="Your plans" action={<span className="num text-[12px] text-mute">{plans.length} published</span>}>
            {!ready ? (
              <div className="grid gap-4 md:grid-cols-2">
                <Skeleton className="h-[248px] rounded-[26px]" />
                <Skeleton className="h-[248px] rounded-[26px]" />
              </div>
            ) : plans.length === 0 ? (
              <EmptyNote title="No plans yet">Fill in the form, or start from a template. A one-minute period lets you watch charges arrive live.</EmptyNote>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {[...plans].reverse().map((p, i) => (
                  <PlanCard key={p.id.toString()} plan={p} i={i} footer={<PlanControls plan={p} />} />
                ))}
              </div>
            )}
          </Panel>

          <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Panel title="Subscribers" action={<span className="text-[12px] text-mute">{active.length} running</span>}>
              {rows.length === 0 ? (
                <EmptyNote title="No subscribers yet">Copy a plan's checkout link and open it, or switch to Subscriber and subscribe yourself.</EmptyNote>
              ) : (
                <ul className="space-y-2">
                  <AnimatePresence initial={false}>
                    {book.map((r) => (
                      <SubscriberRow key={r.sub.id.toString()} row={r} due={isDue(r)} onCollect={() => void collect(r)} canSign={!!w.signer} />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </Panel>
            <KeeperLog log={log} on={keeper} />
          </div>
        </div>
      </div>
    </div>
  );
}

function PlanControls({ plan }: { plan: Plan }) {
  const run = useTx();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}${href(`pay/${plan.id}`)}`;
  return (
    <>
      <span className="text-mute">
        <span className="num text-ink-2">{plan.subscribers}</span> active
      </span>
      <div className="flex items-center gap-1">
        <button
          className="flex h-8 items-center gap-1.5 rounded-full px-3 text-ink-2 transition hover:bg-white/[0.06] hover:text-ink"
          onClick={() => {
            void navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
        >
          {copied ? <Check className="size-3.5 text-lime" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Link"}
        </button>
        <button
          className="flex h-8 items-center gap-1.5 rounded-full px-3 text-ink-2 transition hover:bg-white/[0.06] hover:text-ink"
          title={plan.active ? "Pause: no new subscribers, no charges" : "Resume"}
          onClick={() => void run(`${plan.active ? "Pause" : "Resume"} ${plan.name}`, (s) => tab.setPlanActive(s, plan.id, !plan.active))}
        >
          {plan.active ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {plan.active ? "Pause" : "Resume"}
        </button>
      </div>
    </>
  );
}

function SubscriberRow({ row: r, due, onCollect, canSign }: { row: Row; due: boolean; onCollect: () => void; canSign: boolean }) {
  const st = Number(r.sub.status);
  return (
    <motion.li
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: st === ACTIVE ? 1 : 0.6 }}
      className="flex items-center gap-3 rounded-[18px] bg-black/20 px-4 py-3 ring-1 ring-white/[0.06]"
    >
      <Mark seed={r.sub.subscriber} size={32} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
          <span className="truncate">
            <span className="num text-mute">#{r.sub.id.toString()}</span> {r.plan.name}
          </span>
          <span className="num shrink-0 text-[12px] text-ink-2">
            {r.sub.periods_paid}/{r.sub.max_periods}
          </span>
        </div>
        <Tube paid={r.sub.periods_paid} max={r.sub.max_periods} status={statusOf(st)} className="mt-2 h-2.5" />
        <div className="mt-1.5 flex items-center justify-between gap-3 text-[11.5px] text-mute">
          <Addr value={r.sub.subscriber} />
          <span>{amount(r.sub.total_paid, r.plan.token)} paid</span>
        </div>
      </div>
      <div className="w-[108px] shrink-0 text-right">
        {st === 1 ? (
          <Pill tone="coral">Cancelled</Pill>
        ) : st === 2 ? (
          <Pill tone="plain">Completed</Pill>
        ) : due ? (
          <button className="btn-ink h-8 w-full px-3 text-[12px]" disabled={!canSign} onClick={onCollect}>
            Collect {amount(r.plan.amount, r.plan.token)}
          </button>
        ) : (
          <span className="text-[12px] text-mute">
            in <Countdown to={Number(r.sub.next_due)} className="text-ink-2" />
          </span>
        )}
      </div>
    </motion.li>
  );
}

function KeeperLog({ log, on }: { log: LogLine[]; on: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [log.length]);
  const tone = { ok: "text-lime", info: "text-ink-2", mute: "text-mute", refused: "text-coral" };
  return (
    <Panel
      title="Keeper"
      action={
        <span className={`flex items-center gap-1.5 text-[12px] ${on ? "text-lime" : "text-mute"}`}>
          <span className={`size-1.5 rounded-full ${on ? "animate-pulse bg-lime" : "bg-faint"}`} />
          {on ? "running" : "idle"}
        </span>
      }
    >
      <div ref={ref} className="scrollbar-none h-[260px] space-y-1.5 overflow-y-auto rounded-[18px] bg-black/35 px-4 py-3.5 font-mono text-[11.5px] leading-relaxed ring-1 ring-white/[0.06]">
        <div className="text-faint">collect() is open to anyone: a server, a bot, or this page.</div>
        <div className="text-faint">The contract refuses anything early, over the cap, or cancelled.</div>
        {log.map((l, i) => (
          <motion.div key={l.t + i} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} className={tone[l.tone]}>
            <span className="text-faint">{new Date(l.t).toLocaleTimeString("en-GB")} </span>
            {l.text}
          </motion.div>
        ))}
      </div>
    </Panel>
  );
}

// ── Composer ─────────────────────────────────────────────────────────────────

const TEMPLATES: { label: string; name: string; price: string; period: number; trial: string }[] = [
  { label: "Live demo", name: "Live demo", price: "1", period: 60, trial: "0" },
  { label: "Monthly app", name: "Pro plan", price: "12", period: 30 * 86_400, trial: "7" },
  { label: "Weekly box", name: "Weekly box", price: "3", period: 7 * 86_400, trial: "0" },
  { label: "Yearly", name: "Annual membership", price: "50", period: 365 * 86_400, trial: "14" },
];

const PERIOD_LABEL = (label: string) => label.replace(" (demo)", "").replace(" (30 days)", "").replace(" (365 days)", "");

function Composer() {
  const w = useWallet();
  const run = useTx();
  const [name, setName] = useState("Pro plan");
  const [price, setPrice] = useState("5");
  const [periodSec, setPeriodSec] = useState(60);
  const [trialDays, setTrialDays] = useState("0");
  const [token, setToken] = useState(XLM_SAC);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  let raw = 0n;
  try {
    raw = toRaw(price || "0", token);
  } catch {
    raw = 0n;
  }
  const sym = tokenInfo(token).symbol;

  const submit = async () => {
    setErr(null);
    if (raw <= 0n) return setErr("Price must be more than zero");
    const trial = Math.round(Number(trialDays || 0) * 86_400);
    setBusy(true);
    await run(`Publish "${name}"`, (s) => tab.createPlan(s, { token, amount: raw, period: periodSec, trial, name }));
    setBusy(false);
  };

  return (
    <Panel title="New plan">
      <div data-composer>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {TEMPLATES.map((t) => (
            <button
              key={t.label}
              onClick={() => {
                setName(t.name);
                setPrice(t.price);
                setPeriodSec(t.period);
                setTrialDays(t.trial);
              }}
              className="h-7 rounded-full bg-white/[0.05] px-3 text-[12px] text-ink-2 ring-1 ring-white/[0.08] transition hover:bg-white/[0.1] hover:text-ink"
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Live preview, as the customer will see it at checkout. */}
        <div className="rounded-[20px] bg-black/30 px-4 py-4 ring-1 ring-white/[0.07]">
          <div className="flex items-start justify-between gap-3">
            <div className="truncate text-[14.5px] font-medium">{name || "Untitled"}</div>
            {Number(trialDays) > 0 && <Pill tone="lime">{trialDays} days free</Pill>}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="display text-[38px] leading-none">
              {price || "0"} {sym}
            </span>
            <span className="text-[13px] text-mute">/ {period(periodSec)}</span>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <Field label="Name">
            <input className="input" maxLength={64} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Price (${sym})`}>
              <input className="input num" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label="Free trial (days)">
              <input className="input num" inputMode="decimal" value={trialDays} onChange={(e) => setTrialDays(e.target.value)} />
            </Field>
          </div>
          <Field label="Charge every" group>
            <div className="grid grid-cols-3 gap-1 rounded-[16px] bg-black/30 p-1 ring-1 ring-white/[0.07]">
              {PERIODS.map((p) => {
                const on = periodSec === p.seconds;
                return (
                  <button
                    key={p.seconds}
                    onClick={() => setPeriodSec(p.seconds)}
                    className={`relative h-9 rounded-[12px] text-[12.5px] transition ${on ? "text-ink" : "text-mute hover:text-ink"}`}
                  >
                    {on && (
                      <motion.span
                        layoutId="period-pill"
                        className="absolute inset-0 rounded-[12px] bg-white/[0.11] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]"
                        transition={{ type: "spring", stiffness: 500, damping: 40 }}
                      />
                    )}
                    <span className="relative">{PERIOD_LABEL(p.label)}</span>
                  </button>
                );
              })}
            </div>
          </Field>
          <details className="group">
            <summary className="cursor-pointer list-none text-[12.5px] text-mute transition hover:text-ink">
              <span className="inline-block transition group-open:rotate-45">+</span> Token contract
            </summary>
            <input className="input num mt-2 text-[12px]" value={token} onChange={(e) => setToken(e.target.value.trim())} />
            <div className="mt-1.5 text-[11.5px] text-mute">Native XLM by default. Any SEP-41 token contract works.</div>
          </details>
          <AnimatePresence>
            {err && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ ease }} className="text-[13px] text-coral">
                {err}
              </motion.div>
            )}
          </AnimatePresence>
          <button className="btn-ink h-12 w-full" disabled={!w.signer || !name || !w.funded || busy} onClick={() => void submit()}>
            {busy ? "Publishing…" : "Publish plan"}
          </button>
          <div className="text-center text-[11.5px] text-mute">One signature · fee ≈ 0.20 XLM · Stellar testnet</div>
        </div>
      </div>
    </Panel>
  );
}

/** A labelled form row. `group` is for a row of buttons, which must not sit inside a <label>. */
function Field({ label, group = false, children }: { label: string; group?: boolean; children: ReactNode }) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="block">
      <span className="mb-1.5 block text-[12.5px] text-mute">{label}</span>
      {children}
    </Tag>
  );
}
