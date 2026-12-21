import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import { Check, Store, X } from "lucide-react";
import { Glass } from "../Glass";
import { LogoMark } from "../Shell";

/**
 * The hero: a subscriber's tab, and the merchant's charge requests arriving at it.
 * Fair ones dock and fill a month. The ones that break the rules bounce off in coral.
 * The refusals are the contract's real errors: a second charge in the same period
 * fails with NotDue (#9); a charge after the last payment fails with NotActive (#8).
 */
const PRICE = 12;
const CAP = 6;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

type Step = { month: string; ok: boolean; why?: string; code?: string };

const SCRIPT: Step[] = [
  { month: "Mar", ok: true },
  { month: "Mar", ok: false, why: "Already charged for March", code: "NotDue" },
  { month: "Apr", ok: true },
  { month: "May", ok: true },
  { month: "Jun", ok: true },
  { month: "Jul", ok: false, why: "Cap reached: 6 of 6 paid", code: "NotActive" },
];
const START_PAID = 2;
const FLY_MS = 900; // request travels to the card
const VERDICT_MS = 1100; // verdict shows before the next request

type Phase = "fly" | "verdict";
type Log = { id: number; step: Step };

export function HeroScene() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0); // index into SCRIPT
  const [phase, setPhase] = useState<Phase>("fly");
  const [paid, setPaid] = useState(START_PAID);
  const [log, setLog] = useState<Log[]>([]);
  const [shake, setShake] = useState(0);
  const step = SCRIPT[i];

  // The loop: fly → verdict → next request. After the script ends, rest, then reset.
  useEffect(() => {
    if (reduce) return;
    if (phase === "fly") {
      const t = setTimeout(() => {
        setPhase("verdict");
        if (step.ok) setPaid((p) => p + 1);
        else setShake((n) => n + 1);
        setLog((l) => [{ id: Date.now(), step }, ...l].slice(0, 2));
      }, FLY_MS);
      return () => clearTimeout(t);
    }
    const last = i === SCRIPT.length - 1;
    const t = setTimeout(
      () => {
        if (last) {
          setPaid(START_PAID);
          setLog([]);
          setI(0);
        } else setI(i + 1);
        setPhase("fly");
      },
      last ? VERDICT_MS + 2200 : VERDICT_MS,
    );
    return () => clearTimeout(t);
  }, [phase, i, step, reduce]);

  // Reduced motion: one still frame that still tells the story.
  const shownPaid = reduce ? 4 : paid;
  const shownLog: Log[] = reduce ? [{ id: 1, step: SCRIPT[1] }, { id: 2, step: { month: "Apr", ok: true } }] : log;

  // A gentle tilt toward the pointer.
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [5, -5]), { stiffness: 120, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-7, 7]), { stiffness: 120, damping: 18 });

  return (
    <div
      className="relative pt-20 [perspective:1400px]"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      <motion.div style={reduce ? undefined : { rotateX: rx, rotateY: ry }} className="relative [transform-style:preserve-3d]">
        {/* ── Incoming charge request ── */}
        {!reduce && (
          <div className="pointer-events-none absolute -top-[52px] right-6 z-30 [transform:translateZ(60px)]">
            <AnimatePresence mode="popLayout">
              <Request key={i} step={step} phase={phase} />
            </AnimatePresence>
          </div>
        )}

        <motion.div key={shake} animate={shake ? { x: [0, -7, 7, -4, 4, 0] } : undefined} transition={{ duration: 0.45 }}>
          <Glass radius={32} bezel={28} strength={40} className="p-6 sm:p-7">
            <div className="relative z-10">
              {/* Header */}
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-[14px] bg-white/[0.06] ring-1 ring-white/10">
                  <LogoMark size={24} />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="text-[15px] font-medium">Darkroom Pro</div>
                  <div className="truncate text-[12.5px] text-mute">{PRICE} XLM / month · example</div>
                </div>
                <span className="rounded-full bg-lime/12 px-2.5 py-1 text-[11.5px] font-medium text-lime ring-1 ring-lime/30">Capped at {CAP}</span>
              </div>

              {/* Total */}
              <div className="mt-7 flex items-end justify-between">
                <div>
                  <div className="text-[12.5px] text-mute">Taken so far</div>
                  <div className="display mt-1 text-[54px] leading-none">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span key={shownPaid} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="inline-block">
                        {shownPaid * PRICE}
                      </motion.span>
                    </AnimatePresence>
                    <span className="ml-1.5 text-[22px] tracking-[-0.02em] text-mute">/ {CAP * PRICE} XLM</span>
                  </div>
                </div>
                <div className="pb-1 text-right text-[12px] leading-snug text-mute">
                  never more than
                  <br />
                  <span className="text-ink-2">{CAP * PRICE} XLM, ever</span>
                </div>
              </div>

              {/* Months */}
              <div className="mt-6 grid grid-cols-6 gap-1.5">
                {MONTHS.map((m, k) => {
                  const on = k < shownPaid;
                  return (
                    <div key={m}>
                      <div className="relative h-14 overflow-hidden rounded-[12px] bg-black/40 shadow-[inset_0_1px_4px_rgb(0_0_0/0.6)] ring-1 ring-white/[0.07]">
                        <motion.div
                          className="absolute inset-[3px] rounded-[9px]"
                          initial={false}
                          animate={{ opacity: on ? 1 : 0, scale: on ? 1 : 0.6 }}
                          transition={{ type: "spring", stiffness: 300, damping: 20 }}
                          style={{ background: "linear-gradient(180deg,#e4ff8f,#c8ff3d 45%,#9ed418)", boxShadow: "inset 0 1px 0 rgb(255 255 255 / .55), 0 0 18px rgb(200 255 61 / .25)" }}
                        />
                      </div>
                      <div className={`mt-1.5 text-center text-[11px] ${on ? "text-ink-2" : "text-faint"}`}>{m}</div>
                    </div>
                  );
                })}
              </div>

              {/* Verdicts */}
              <div className="mt-6 h-[104px] space-y-2">
                <AnimatePresence initial={false}>
                  {shownLog.map((l) => (
                    <motion.div
                      key={l.id}
                      layout
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35 }}
                      className={`flex items-center gap-3 rounded-[16px] px-3.5 py-2.5 ring-1 ${l.step.ok ? "bg-black/25 ring-white/[0.07]" : "bg-coral/[0.08] ring-coral/25"}`}
                    >
                      <span className={`grid size-6 shrink-0 place-items-center rounded-full ${l.step.ok ? "bg-lime text-paper" : "bg-coral/20 text-coral"}`}>
                        {l.step.ok ? <Check className="size-3.5" strokeWidth={3} /> : <X className="size-3.5" strokeWidth={3} />}
                      </span>
                      <div className="min-w-0 flex-1 text-[13px] leading-tight">
                        <div className={l.step.ok ? "text-ink" : "text-coral"}>{l.step.ok ? `${l.step.month} · ${PRICE} XLM collected` : "Refused by the contract"}</div>
                        <div className="truncate text-[11.5px] text-mute">{l.step.ok ? "On schedule, within the cap" : l.step.why}</div>
                      </div>
                      {l.step.code && <span className="num shrink-0 text-[11px] text-coral/80">{l.step.code}</span>}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </Glass>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** A merchant's charge request: flies in, then is accepted into the card or thrown back. */
function Request({ step, phase }: { step: Step; phase: Phase }) {
  const verdict = phase === "verdict";
  const bounced = verdict && !step.ok;
  const accepted = verdict && step.ok;
  return (
    <motion.div
      initial={{ opacity: 0, x: 90, y: -50, rotate: 6, scale: 0.9 }}
      animate={
        accepted
          ? { opacity: [1, 1, 0], x: [0, 0, -60], y: [0, 0, 120], scale: [1, 1, 0.6], rotate: 0 }
          : bounced
            ? { opacity: [1, 1, 1, 0], x: [0, -6, 6, 140], y: [0, 0, 0, -90], rotate: [0, -3, 3, 14], scale: 1 }
            : { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }
      }
      exit={{ opacity: 0 }}
      transition={verdict ? { duration: 0.9, times: bounced ? [0, 0.2, 0.4, 1] : [0, 0.35, 1], ease: "easeInOut" } : { type: "spring", stiffness: 140, damping: 16 }}
      className={`flex items-center gap-2.5 rounded-full py-2 pr-4 pl-2 text-[13px] whitespace-nowrap shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8)] ring-1 backdrop-blur-2xl transition-colors duration-200 ${
        bounced ? "bg-coral/15 text-coral ring-coral/40" : accepted ? "bg-lime/15 text-lime ring-lime/40" : "bg-white/[0.08] text-ink ring-white/15"
      }`}
    >
      <span className={`grid size-7 place-items-center rounded-full text-[10px] font-semibold ${bounced ? "bg-coral text-paper" : accepted ? "bg-lime text-paper" : "bg-white/10 text-ink-2"}`}>
        {bounced ? <X className="size-3.5" strokeWidth={3} /> : accepted ? <Check className="size-3.5" strokeWidth={3} /> : <Store className="size-3.5" />}
      </span>
      <span>
        Merchant: charge {PRICE} XLM <span className="text-mute">for {step.month}</span>
      </span>
    </motion.div>
  );
}
