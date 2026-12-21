import { AnimatePresence, motion, useInView } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Glass } from "../Glass";

const ease = [0.2, 0.7, 0.2, 1] as const;
const PRICE = 12;
const N = 6;

/** Runs `tick` every `ms` while the element is on screen. */
function useLoop(ms: number, tick: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-15% 0px" });
  const fn = useRef(tick);
  fn.current = tick;
  useEffect(() => {
    if (!inView || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => fn.current(), ms);
    return () => clearInterval(id);
  }, [inView, ms]);
  return ref;
}

// ── 1 · Approve an exact amount ───────────────────────────────────────────────

function Approve() {
  const [n, setN] = useState(N);
  const ref = useLoop(2200, () => setN((k) => (k === 6 ? 3 : k === 3 ? 12 : 6)));
  return (
    <div ref={ref} className="flex h-full flex-col justify-between">
      <div className="flex items-baseline gap-2 text-[15px] text-mute">
        <span className="num text-ink-2">{PRICE} XLM</span>
        <span>×</span>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={n} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="num text-ink-2">
            {n}
          </motion.span>
        </AnimatePresence>
        <span>payments</span>
      </div>
      <div>
        <div className="text-[12.5px] text-mute">Approved, exactly</div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={n} initial={{ opacity: 0, filter: "blur(6px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="display mt-1 text-[52px] leading-none">
            <span className="num">{PRICE * n}</span> <span className="text-[24px] tracking-[-0.02em] text-mute">XLM</span>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="relative h-3 overflow-hidden rounded-full bg-black/40 ring-1 ring-white/10">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-lime/80" initial={false} animate={{ width: `${(n / 12) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 18 }} />
      </div>
    </div>
  );
}

// ── 2 · One charge per period ────────────────────────────────────────────────

function PerPeriod() {
  const [t, setT] = useState(0); // in tenths of a period
  const ref = useLoop(140, () => setT((x) => (x >= N * 10 + 14 ? 0 : x + 1)));
  const now = Math.min(t / 10, N);
  const paid = Math.min(N, Math.floor(now) + 1);
  return (
    <div ref={ref} className="flex h-full flex-col justify-between">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-mute">
          Month <span className="num text-ink">{Math.min(N, Math.floor(now) + 1)}</span>
        </span>
        <span className="num text-ink-2">{paid * PRICE} XLM paid</span>
      </div>
      <div className="relative">
        <div className="grid grid-cols-6 gap-1.5">
          {Array.from({ length: N }, (_, i) => (
            <div key={i} className="relative h-14 overflow-hidden rounded-[10px] bg-black/35 ring-1 ring-white/10">
              <motion.div
                className="absolute inset-0 rounded-[10px]"
                initial={false}
                animate={{ opacity: i < paid ? 1 : 0, scale: i < paid ? 1 : 0.6 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                style={{ background: "linear-gradient(180deg,#e4ff8f,#c8ff3d 45%,#9ed418)", boxShadow: "inset 0 2px 0 rgb(255 255 255 / .5)" }}
              />
            </div>
          ))}
        </div>
        {/* the clock */}
        <div className="pointer-events-none absolute -inset-y-2 w-px bg-white/70 shadow-[0_0_10px_rgb(255_255_255/0.6)]" style={{ left: `${(now / N) * 100}%` }} />
      </div>
      <div className="flex justify-between text-[11.5px] text-faint">
        <span>Jan</span>
        <span>Jun</span>
      </div>
    </div>
  );
}

// ── 3 · Cancel, and the rest comes back ──────────────────────────────────────

function Cancel() {
  const [on, setOn] = useState(true);
  const ref = useLoop(2600, () => setOn((v) => !v));
  const paid = 2;
  return (
    <div ref={ref} className="flex h-full flex-col justify-between">
      <button onClick={() => setOn((v) => !v)} className="flex items-center justify-between rounded-full bg-black/30 py-2 pr-2 pl-4 ring-1 ring-white/10" aria-label="Toggle the tab">
        <span className="text-[14px]">{on ? "Tab active" : "Tab cancelled"}</span>
        <span className={`relative h-7 w-12 rounded-full transition-colors duration-300 ${on ? "bg-lime" : "bg-white/15"}`}>
          <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={`absolute top-1 size-5 rounded-full bg-white shadow ${on ? "right-1" : "left-1"}`} />
        </span>
      </button>
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: N }, (_, i) => (
          <motion.div
            key={i}
            animate={{ opacity: i < paid ? 1 : on ? 1 : 0.18, y: i >= paid && !on ? 6 : 0 }}
            transition={{ duration: 0.5, delay: on ? 0 : (i - paid) * 0.06, ease }}
            className={`h-3 rounded-full ${i < paid ? "bg-lime" : "bg-white/12 ring-1 ring-white/15"}`}
          />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={String(on)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="text-[13px]">
          {on ? (
            <span className="text-mute">
              <span className="num text-ink-2">{(N - paid) * PRICE} XLM</span> still approved
            </span>
          ) : (
            <span className="text-ink">
              <span className="num text-lime">{(N - paid) * PRICE} XLM</span> released back to you
            </span>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Section ──────────────────────────────────────────────────────────────────

const STEPS: { n: string; title: string; body: string; demo: ReactNode }[] = [
  {
    n: "1",
    title: "Approve an exact amount",
    body: "Subscribing signs one token allowance: price × the number of payments you choose. That figure is the most Tab can ever move.",
    demo: <Approve />,
  },
  {
    n: "2",
    title: "Pay once per period",
    body: "The merchant can collect one payment when each period starts. Early attempts are refused, and missed months are skipped, never back-billed.",
    demo: <PerPeriod />,
  },
  {
    n: "3",
    title: "Cancel any time",
    body: "One signature ends the tab. Whatever was approved but not yet paid is released in the same transaction.",
    demo: <Cancel />,
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto w-full max-w-[66rem] scroll-mt-28 px-5 py-28">
      <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.8, ease }}
          className="display text-[clamp(2.6rem,5.4vw,4.4rem)]"
        >
          How it works
        </motion.h2>
        <p className="max-w-[22rem] text-[15.5px] leading-relaxed text-ink-2 md:pb-2">Three rules, written into a contract on Stellar. Not a policy you have to trust.</p>
      </div>

      <div className="mt-14 grid gap-5 lg:grid-cols-3">
        {STEPS.map((s, i) => (
          <motion.div
            key={s.n}
            initial={{ opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.8, delay: i * 0.1, ease }}
            className={i === 1 ? "lg:translate-y-12" : ""}
          >
            <Glass radius={30} bezel={28} strength={44} className="flex h-full flex-col p-6">
              <div className="relative z-10 h-[190px] rounded-[20px] bg-black/25 p-5 ring-1 ring-white/[0.06]">{s.demo}</div>
              <div className="relative z-10 mt-6 flex items-start gap-3 px-1">
                <span className="num mt-[3px] grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.08] text-[12px] text-ink-2 ring-1 ring-white/10">{s.n}</span>
                <div>
                  <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{s.title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{s.body}</p>
                </div>
              </div>
            </Glass>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
