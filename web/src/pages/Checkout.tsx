import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, CalendarClock, Check, Copy, Lock, Undo2 } from "lucide-react";
import { Glass } from "../components/Glass";
import { Addr, Countdown, Mark, Skeleton } from "../components/kit";
import { EmptyNote, Panel, Pill, ease, useActAs } from "../components/app";
import { useTx } from "../components/tx";
import { tab, type Plan } from "../lib/chain";
import { XLM_SAC } from "../lib/config";
import { amount, period, span } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { useLive } from "../lib/live";
import { href } from "../lib/router";
import { useWallet } from "../lib/wallet";

const PRESETS = [1, 3, 6, 12, 24];

export function Checkout({ id }: { id: string }) {
  useActAs("customer");
  const { planById, ready } = useLive();
  // A shared checkout link should open fast, so read this one plan directly rather
  // than waiting for the app's full plan list. The live store takes over once loaded.
  const direct = useAsync(() => (/^\d+$/.test(id) ? tab.plan(BigInt(id)) : Promise.reject(new Error("bad id"))), [id]);
  const plan = planById.get(id) ?? direct.data;

  if (!plan) {
    if (!ready && !direct.error)
      return (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
          <Skeleton className="h-[560px] rounded-[30px]" />
          <Skeleton className="h-[560px] rounded-[30px]" />
        </div>
      );
    return (
      <div className="mx-auto max-w-xl pt-6">
        <EmptyNote
          title={`Plan #${id} isn't here`}
          action={
            <a className="btn-ink h-11 px-5" href={href("plans")}>
              Browse plans <ArrowRight className="size-4" />
            </a>
          }
        >
          It may not exist on this network yet.
        </EmptyNote>
      </div>
    );
  }
  return <Offer plan={plan} />;
}

function Offer({ plan }: { plan: Plan }) {
  const w = useWallet();
  const run = useTx();
  const [max, setMax] = useState(12);
  const [done, setDone] = useState<{ subId: bigint; at: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const cap = plan.amount * BigInt(max);
  const trial = Number(plan.trial) > 0;
  const own = w.address === plan.merchant;
  const low = plan.token === XLM_SAC && w.xlm !== null && w.funded && w.xlm < plan.amount && !trial;
  const preparing = w.busy || w.funded === null || (w.role !== "wallet" && w.funded === false);
  const price = amount(plan.amount, plan.token);

  const subscribe = async () => {
    setBusy(true);
    const sub = await run(`Subscribe to ${plan.name}`, (s) => tab.subscribe(s, plan.id, max));
    setBusy(false);
    if (sub !== undefined) setDone({ subId: sub, at: Date.now() / 1000 });
  };

  return (
    <div className="space-y-6">
      <a href={href("plans")} className="inline-flex items-center gap-2 text-[13px] text-mute transition hover:text-ink">
        <ArrowLeft className="size-3.5" /> All plans
      </a>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_440px] xl:grid-rows-[auto_1fr]">
        {/* ── The offer ── */}
        <div className="xl:col-start-1 xl:row-start-1">
          <header className="pb-1">
            <div className="flex items-center gap-3">
              <Mark seed={plan.merchant} size={44} />
              <div className="leading-tight">
                <div className="text-[13px] text-mute">Plan #{plan.id.toString()} from</div>
                <Addr value={plan.merchant} />
              </div>
            </div>
            <h1 className="display mt-6 text-[clamp(2.6rem,5vw,4.2rem)]">{plan.name}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="display text-[40px] leading-none">{price}</span>
              <span className="text-[15px] text-mute">every {period(plan.period)}</span>
              {trial && <Pill tone="lime">{span(plan.trial)} free trial</Pill>}
              {!plan.active && <Pill tone="coral">Paused by the merchant</Pill>}
            </div>
          </header>
        </div>

        {/* ── Your terms: second on phones, a sticky column on desktop ── */}
        <div className="xl:sticky xl:top-24 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <Glass radius={32} bezel={28} strength={38} className="p-6 sm:p-7">
            <div className="relative z-10">
              <AnimatePresence mode="wait">
                {done ? (
                  <Success key="done" planName={plan.name} subId={done.subId} max={max} next={done.at + (trial ? Number(plan.trial) : Number(plan.period))} />
                ) : (
                  <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
                    <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Your terms</h2>
                    <p className="mt-1 text-[13px] text-mute">Choose the most payments this tab may ever take.</p>

                    <div className="mt-6 flex items-end justify-between gap-4">
                      <div>
                        <div className="text-[12.5px] text-mute">Payments</div>
                        <div className="display mt-1 text-[52px] leading-none">{max}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[12.5px] text-mute">Most it can ever take</div>
                        <motion.div key={max} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="display mt-1 text-[32px] leading-none text-lime">
                          {amount(cap, plan.token)}
                        </motion.div>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-5 gap-1 rounded-full bg-black/30 p-1 ring-1 ring-white/[0.07]">
                      {PRESETS.map((n) => (
                        <button key={n} onClick={() => setMax(n)} className={`num relative h-9 rounded-full text-[13.5px] transition ${max === n ? "text-ink" : "text-mute hover:text-ink"}`}>
                          {max === n && (
                            <motion.span
                              layoutId="cap-pill"
                              className="absolute inset-0 rounded-full bg-white/[0.12] shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]"
                              transition={{ type: "spring", stiffness: 500, damping: 40 }}
                            />
                          )}
                          <span className="relative">{n}</span>
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={60}
                      value={Math.min(max, 60)}
                      onChange={(e) => setMax(Number(e.target.value))}
                      className="glass-range mt-3 w-full"
                      aria-label="Number of payments"
                    />

                    <dl className="mt-6 space-y-2.5 text-[13.5px]">
                      <Row k={trial ? "Today (free trial)" : "Today"} v={trial ? amount(0n, plan.token) : price} />
                      <Row k={`Then every ${period(plan.period)}`} v={price} />
                      <Row k="Total if every payment is taken" v={amount(cap, plan.token)} strong />
                    </dl>

                    <div className="mt-6 rounded-[18px] bg-lime/[0.06] px-4 py-3.5 ring-1 ring-lime/20">
                      <div className="flex items-center gap-2 text-[13.5px] font-medium text-ink">
                        <Lock className="size-3.5 text-lime" /> Guaranteed by the contract
                      </div>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
                        The allowance is exactly {amount(cap, plan.token)}. Charges come at most once every {period(plan.period)}, and you can cancel any time.
                      </p>
                    </div>

                    <div className="mt-6">
                      {own ? (
                        <div className="rounded-[18px] bg-black/25 p-4 text-[13.5px] text-ink-2 ring-1 ring-white/[0.07]">
                          This is your own plan, and the contract won't let a merchant subscribe to itself. Sign with <b className="text-ink">Demo accounts</b> or another wallet from the account menu to try it.
                        </div>
                      ) : (
                        <>
                          <button className="btn-ink h-[54px] w-full text-[15.5px]" disabled={!w.signer || !plan.active || preparing || busy} onClick={() => void subscribe()}>
                            {preparing ? "Preparing your account…" : busy ? "Signing…" : trial ? "Start free trial" : `Subscribe · pay ${price}`}
                          </button>
                          {low && <div className="mt-2 text-center text-[12px] text-coral">This account's balance is too low for the first payment.</div>}
                          <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                            <div className="flex items-center gap-2.5">
                              {w.address && <Mark seed={w.address} size={28} />}
                              <div className="leading-tight">
                                <div className="text-[12.5px] text-ink">Paying from</div>
                                <div className="num text-[11px] text-mute">{w.address ? `${w.address.slice(0, 6)}…${w.address.slice(-4)}` : "—"}</div>
                              </div>
                            </div>
                            <div className="text-right leading-tight">
                              <div className="num text-[12.5px] text-ink">{w.xlm !== null ? amount(w.xlm, XLM_SAC) : "…"}</div>
                              <div className="text-[11px] text-mute">one signature · fee ≈ 0.45 XLM</div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </Glass>
        </div>

        <div className="space-y-5 xl:col-start-1 xl:row-start-2">

          <Schedule plan={plan} max={max} price={price} />

          <div className="grid gap-3 md:grid-cols-3">
            <Guarantee icon={<Lock className="size-4" />} title="A hard cap">
              You approve exactly {amount(cap, plan.token)}. The contract can't move a stroop more.
            </Guarantee>
            <Guarantee icon={<CalendarClock className="size-4" />} title="Once per period">
              Never early, never back-billed. A missed month is skipped, not charged twice.
            </Guarantee>
            <Guarantee icon={<Undo2 className="size-4" />} title="Cancel any time">
              From My tabs, in one signature. The unused allowance is released at once.
            </Guarantee>
          </div>

          <ShareLine subscribers={plan.subscribers} />
        </div>

      </div>
    </div>
  );
}

function Row({ k, v, strong = false }: { k: string; v: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "border-t border-white/[0.07] pt-2.5" : ""}`}>
      <dt className={strong ? "text-ink" : "text-mute"}>{k}</dt>
      <dd className={`num ${strong ? "text-ink" : "text-ink-2"}`}>{v}</dd>
    </div>
  );
}

function Guarantee({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="tab-glass rounded-[22px] px-5 py-4">
      <div className="relative z-10">
        <div className="flex items-center gap-2 text-[14px] font-medium">
          <span className="grid size-7 place-items-center rounded-full bg-white/[0.06] text-lime ring-1 ring-white/10">{icon}</span>
          {title}
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-mute">{children}</p>
      </div>
    </div>
  );
}

/** The actual dates each charge can happen, if every one goes through. */
function Schedule({ plan, max, price }: { plan: Plan; max: number; price: string }) {
  const every = Number(plan.period);
  const first = Number(plan.trial);
  const start = Date.now() / 1000;
  const shown = Math.min(max, 6);
  const fmt = (t: number) =>
    new Date(t * 1000).toLocaleString(undefined, every < 86_400 ? { hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric", year: "numeric" });
  return (
    <Panel title="Charge schedule" action={<span className="text-[12px] text-mute">if every payment is taken</span>}>
      <ol className="relative">
        <span className="absolute top-3 bottom-3 left-[11px] w-px bg-white/[0.08]" />
        {Array.from({ length: shown }, (_, k) => {
          const t = start + first + k * every;
          const now = k === 0 && first === 0;
          return (
            <motion.li
              key={`${k}-${max}`}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: k * 0.04, ease }}
              className="relative flex items-center gap-4 py-2.5"
            >
              <span className={`relative grid size-[23px] shrink-0 place-items-center rounded-full text-[10.5px] ring-1 ${now ? "bg-lime text-paper ring-lime" : "bg-paper-2 text-mute ring-white/10"}`}>
                <span className="num">{k + 1}</span>
              </span>
              <span className="flex-1 text-[14px] text-ink-2">
                {now ? "Today, when you subscribe" : k === 0 ? `After the trial · ${fmt(t)}` : fmt(t)}
              </span>
              <span className="num text-[13.5px] text-ink">{price}</span>
            </motion.li>
          );
        })}
      </ol>
      <div className="mt-2 border-t border-white/[0.07] pt-3 text-[12.5px] text-mute">
        {max > shown ? `+ ${max - shown} more, then the tab closes itself.` : "Then the tab closes itself. Nothing renews on its own."}
      </div>
    </Panel>
  );
}

function ShareLine({ subscribers }: { subscribers: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-mute">
      <span>
        <span className="num text-ink">{subscribers}</span> active {subscribers === 1 ? "tab" : "tabs"} on this plan
      </span>
      <button
        className="inline-flex items-center gap-1.5 transition hover:text-ink"
        onClick={() => {
          void navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        }}
      >
        {copied ? <Check className="size-3.5 text-lime" /> : <Copy className="size-3.5" />} {copied ? "Link copied" : "Copy checkout link"}
      </button>
    </div>
  );
}

function Success({ planName, subId, max, next }: { planName: string; subId: bigint; max: number; next: number }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, ease }}>
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        className="grid size-14 place-items-center rounded-full bg-lime text-paper shadow-[0_0_40px_rgb(200_255_61/0.35)]"
      >
        <Check className="size-7" strokeWidth={2.5} />
      </motion.div>
      <h2 className="display mt-6 text-[40px]">You're subscribed.</h2>
      <p className="mt-2 text-[14px] text-ink-2">
        {planName} is live as tab #{subId.toString()}, confirmed on chain. It can take at most {max} {max === 1 ? "payment" : "payments"}.
      </p>
      <div className="mt-6 rounded-[20px] bg-black/30 px-5 py-4 ring-1 ring-white/[0.07]">
        <div className="text-[12.5px] text-mute">The next charge can't happen before</div>
        <Countdown to={next} className="display mt-1 block text-[40px] leading-none" />
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <a className="btn-ink h-12 flex-1 px-5" href={href("me")}>
          View my tabs <ArrowRight className="size-4" />
        </a>
        <a className="btn-line h-12 px-5" href={href("plans")}>
          More plans
        </a>
      </div>
    </motion.div>
  );
}
