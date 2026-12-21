import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Glass } from "../Glass";

/**
 * "Try to overcharge it": the visitor plays the merchant against a client-side
 * mirror of `collect` in contracts/tab/src/lib.rs. Nothing is sent.
 * Time is in months; payment k (0-based) becomes collectable at t = k.
 */
const PRICE = 10;
const MAX = 6;
const MONTHS = 10;
const ease = [0.2, 0.7, 0.2, 1] as const;

type Trick = "double" | "backbill" | "cancelled" | "cap";
type Attempt = {
  id: number;
  at: number;
  ok: boolean;
  note?: boolean;
  title: string;
  why: string;
};
type Sim = {
  t: number;
  nextDue: number;
  paid: number;
  cancelled: boolean;
  charged: number[];
  skipped: number[];
  log: Attempt[];
  n: number;
  refusals: number;
};

const TRICKS: { id: Trick; title: string; how: string }[] = [
  {
    id: "double",
    title: "Charge twice in the same month",
    how: "Press Collect again right away.",
  },
  {
    id: "backbill",
    title: "Back-bill the months you missed",
    how: "Skip ahead 3 months, then collect.",
  },
  {
    id: "cancelled",
    title: "Charge after they cancel",
    how: "Cancel as the customer, then collect.",
  },
  {
    id: "cap",
    title: "Take more than they approved",
    how: "Keep collecting past payment 6.",
  },
];

const fresh = (): Sim => ({
  t: 0,
  nextDue: 1,
  paid: 1,
  cancelled: false,
  charged: [0],
  skipped: [],
  log: [
    {
      id: 0,
      at: 0,
      ok: true,
      title: "Payment 1 collected",
      why: "Charged when the customer subscribed.",
    },
  ],
  n: 1,
  refusals: 0,
});

const month = (t: number) => Math.floor(t + 1e-9);
function when(t: number) {
  const m = month(t);
  const w = Math.round((t - m) * 4);
  return `Month ${m + 1}${w ? `, week ${w + 1}` : ""}`;
}

export function Overcharge() {
  const [s, setS] = useState<Sim>(fresh);
  const [tried, setTried] = useState<Set<Trick>>(new Set());

  const mark = (k: Trick) =>
    setTried((old) => (old.has(k) ? old : new Set(old).add(k)));
  const log = (
    x: Sim,
    ok: boolean,
    title: string,
    why: string,
    note = false,
  ): Sim => ({
    ...x,
    n: x.n + 1,
    refusals: x.refusals + (ok ? 0 : 1),
    log: [{ id: x.n, at: x.t, ok, note, title, why }, ...x.log].slice(0, 4),
  });

  const collect = () => {
    const x = s;
    if (x.cancelled) {
      mark("cancelled");
      return setS(
        log(
          x,
          false,
          "Tab is cancelled",
          "The customer cancelled, so nothing more can be pulled. Error NotActive (#8).",
        ),
      );
    }
    if (x.paid >= MAX) {
      mark("cap");
      return setS(
        log(
          x,
          false,
          "Cap reached",
          `All ${MAX} approved payments are used. Error NotActive (#8).`,
        ),
      );
    }
    if (x.t + 1e-9 < x.nextDue) {
      mark("double");
      return setS(
        log(
          x,
          false,
          "Not due yet",
          `Month ${x.nextDue + 1} hasn't started. Error NotDue (#9).`,
        ),
      );
    }
    const m = month(x.t);
    const missed = m - x.nextDue;
    if (missed > 0) mark("backbill");
    const skipped = Array.from({ length: missed }, (_, i) => x.nextDue + i);
    setS(
      log(
        {
          ...x,
          paid: x.paid + 1,
          nextDue: m + 1,
          charged: [...x.charged, m],
          skipped: [...x.skipped, ...skipped],
        },
        true,
        `Payment ${x.paid + 1} collected`,
        missed > 0
          ? `Only this month is charged. The ${missed} missed month${missed > 1 ? "s are" : " is"} skipped, never back-billed.`
          : `${PRICE} XLM for month ${m + 1}.`,
      ),
    );
  };

  const wait = (d: number) =>
    setS((x) => ({ ...x, t: Math.min(x.t + d, MONTHS - 0.25) }));
  const cancel = () =>
    setS((x) =>
      x.cancelled
        ? x
        : log(
            { ...x, cancelled: true },
            true,
            "Customer cancelled",
            "One signature. The unused allowance is released.",
            true,
          ),
    );

  const status = s.cancelled
    ? { label: "Cancelled", cls: "text-coral", dot: "bg-coral" }
    : s.paid >= MAX
      ? { label: "Cap reached", cls: "text-ink", dot: "bg-white" }
      : { label: "Active", cls: "text-ink", dot: "bg-lime" };

  return (
    <section
      id="try"
      className="mx-auto w-full max-w-[66rem] scroll-mt-28 px-5 py-28"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[.85fr_1.15fr] lg:grid-rows-[auto_1fr] lg:gap-x-14 lg:gap-y-0">
        {/* ── The brief ── */}
        <div className="lg:col-start-1 lg:row-start-1">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.8, ease }}
            className="display text-[clamp(2.6rem,5vw,4.2rem)]"
          >
            Try to overcharge it.
          </motion.h2>
          <p className="mt-6 text-[16px] leading-relaxed text-ink-2">
            You're the merchant now. A customer agreed to pay{" "}
            <span className="text-ink">{PRICE} XLM a month</span>, for{" "}
            <span className="text-ink">at most {MAX} months</span>. See if you
            can take more than that.
          </p>
          <p className="mt-3 text-[14px] leading-relaxed text-mute">
            These are the contract's own rules, running in your browser. Nothing
            is sent.
          </p>
        </div>

        {/* ── The merchant console ── */}
        <motion.div
          initial={{ opacity: 0, y: 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.9, ease }}
          className="lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          <Glass radius={34} bezel={30} strength={48} className="p-6 sm:p-7">
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[15px] font-medium">
                    Merchant console
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-mute">
                    Agreed: {PRICE} XLM / month · up to {MAX} payments
                  </div>
                </div>
                <span
                  className={`flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1 text-[12.5px] ring-1 ring-white/10 ${status.cls}`}
                >
                  <span className={`size-1.5 rounded-full ${status.dot}`} />{" "}
                  {status.label}
                </span>
              </div>

              {/* money */}
              <div className="mt-7 flex items-end justify-between gap-4">
                <div>
                  <div className="text-[12.5px] text-mute">Collected</div>
                  <div className="display mt-1 text-[52px] leading-none">
                    <span className="num">{PRICE * s.paid}</span>
                    <span className="ml-2 text-[20px] font-medium tracking-[-0.02em] text-mute">
                      / {PRICE * MAX} XLM
                    </span>
                  </div>
                </div>
                <div className="pb-1 text-right">
                  <div className="text-[12.5px] text-mute">Payments</div>
                  <div className="num mt-1 text-[15px]">
                    {s.paid} / {MAX}
                  </div>
                </div>
              </div>

              {/* timeline */}
              <div className="mt-6 rounded-[20px] bg-black/30 p-4 ring-1 ring-white/[0.06]">
                <div className="flex items-baseline justify-between text-[12.5px]">
                  <span className="text-ink">{when(s.t)}</span>
                  <span className="text-mute">
                    {s.cancelled || s.paid >= MAX
                      ? "No more payments"
                      : `Next payment from month ${s.nextDue + 1}`}
                  </span>
                </div>
                <div className="relative mt-3">
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: MONTHS }, (_, i) => {
                      const paid = s.charged.includes(i);
                      const skip = s.skipped.includes(i);
                      return (
                        <div
                          key={i}
                          className="relative h-11 overflow-hidden rounded-[9px] bg-white/[0.04] ring-1 ring-white/[0.07]"
                        >
                          <motion.div
                            className="absolute inset-0 rounded-[9px]"
                            initial={false}
                            animate={{
                              opacity: paid ? 1 : 0,
                              scale: paid ? 1 : 0.5,
                            }}
                            transition={{
                              type: "spring",
                              stiffness: 300,
                              damping: 20,
                            }}
                            style={{
                              background:
                                "linear-gradient(180deg,#e4ff8f,#c8ff3d 45%,#9ed418)",
                              boxShadow: "inset 0 2px 0 rgb(255 255 255 / .5)",
                            }}
                          />
                          {skip && (
                            <div
                              className="absolute inset-0 rounded-[9px] bg-[repeating-linear-gradient(135deg,rgb(255_111_94/0.45)_0_1.5px,transparent_1.5px_6px)]"
                              title="Skipped, not back-billed"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <motion.div
                    className="pointer-events-none absolute -inset-y-1.5 w-[2px] rounded-full bg-white shadow-[0_0_12px_rgb(255_255_255/0.7)]"
                    initial={false}
                    animate={{ left: `calc(${(s.t / MONTHS) * 100}% - 1px)` }}
                    transition={{ type: "spring", stiffness: 160, damping: 24 }}
                  />
                </div>
                <div className="mt-2.5 flex gap-4 text-[11.5px] text-mute">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-[3px] bg-lime" /> charged
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-[3px] bg-[repeating-linear-gradient(135deg,rgb(255_111_94/0.8)_0_1px,transparent_1px_3px)] ring-1 ring-coral/40" />{" "}
                    skipped, not back-billed
                  </span>
                </div>
              </div>

              {/* controls */}
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <motion.button
                  key={s.refusals}
                  animate={s.refusals ? { x: [0, -6, 5, -3, 0] } : {}}
                  transition={{ duration: 0.35 }}
                  className="btn-ink h-11 w-full px-5 sm:w-auto"
                  onClick={collect}
                >
                  Collect payment
                </motion.button>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <span className="mr-1 text-[12.5px] whitespace-nowrap text-mute">
                    Skip ahead
                  </span>
                  {[
                    [0.25, "1 week"],
                    [1, "1 month"],
                    [3, "3 months"],
                  ].map(([d, l]) => (
                    <button
                      key={l}
                      className="btn-line h-9 px-3 text-[13px]"
                      onClick={() => wait(d as number)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-5 text-[13px]">
                <button
                  className="text-ink-2 underline decoration-white/20 underline-offset-4 transition hover:text-ink disabled:opacity-40"
                  disabled={s.cancelled}
                  onClick={cancel}
                >
                  Cancel as the customer
                </button>
                <button
                  className="flex items-center gap-1.5 text-mute transition hover:text-ink"
                  onClick={() => setS(fresh())}
                >
                  <RotateCcw className="size-3.5" /> Start over
                </button>
              </div>

              {/* attempts */}
              <div className="mt-6 space-y-1.5">
                <AnimatePresence initial={false}>
                  {s.log.map((a) => (
                    <motion.div
                      key={a.id}
                      layout
                      initial={{ opacity: 0, y: -10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35, ease }}
                      className={`flex items-start gap-3 rounded-[16px] px-3.5 py-3 ring-1 ${a.ok ? "bg-white/[0.03] ring-white/[0.06]" : "bg-coral/[0.07] ring-coral/25"}`}
                    >
                      <span
                        className={`mt-px shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${a.note ? "bg-white/15 text-ink" : a.ok ? "bg-lime text-paper" : "bg-coral text-paper"}`}
                      >
                        {a.note ? "Cancelled" : a.ok ? "Paid" : "Refused"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                          <span className="text-ink">{a.title}</span>
                          <span className="num shrink-0 text-[11.5px] text-faint">
                            {when(a.at)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[12.5px] leading-snug text-mute">
                          {a.why}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </Glass>
        </motion.div>

        <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
          <div className="flex items-baseline justify-between lg:mt-10">
            <span className="text-[14px] font-medium">Four ways to try</span>
            <span className="num text-[12.5px] text-mute">
              {tried.size} of {TRICKS.length} blocked
            </span>
          </div>
          <ul className="mt-3 space-y-2">
            {TRICKS.map((k) => {
              const done = tried.has(k.id);
              return (
                <li
                  key={k.id}
                  className={`flex items-start gap-3 rounded-[18px] px-4 py-3.5 ring-1 transition-colors duration-500 ${done ? "bg-lime/[0.06] ring-lime/25" : "bg-white/[0.03] ring-white/[0.07]"}`}
                >
                  <span
                    className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full transition-colors duration-500 ${done ? "bg-lime text-paper" : "ring-1 ring-white/20"}`}
                  >
                    <AnimatePresence>
                      {done && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{
                            type: "spring",
                            stiffness: 500,
                            damping: 20,
                          }}
                        >
                          <Check className="size-3" strokeWidth={3} />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[14.5px] text-ink">{k.title}</span>
                      {done && (
                        <span className="shrink-0 text-[12px] font-medium text-lime">
                          Blocked
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[13px] text-mute">{k.how}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
