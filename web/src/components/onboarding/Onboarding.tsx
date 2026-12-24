import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Mascot, type Mood } from "./Mascot";
import { isListed } from "../../lib/config";
import { useLive } from "../../lib/live";
import { go, href } from "../../lib/router";

/**
 * First visit to the app: Cap says hello, explains Tab in three cards, then walks the
 * user around the dashboard with a spotlight. Anything can start it again via useTour().
 * Elements opt in with a `data-tour="<key>"` attribute; steps whose element isn't on
 * screen (say, the sidebar on a phone) are skipped.
 */
const DONE_KEY = "tab.tour";
const ease = [0.2, 0.7, 0.2, 1] as const;

type Ctx = { start: () => void };
const TourCtx = createContext<Ctx>({ start: () => {} });
export const useTour = () => useContext(TourCtx);

type Stage = "off" | "welcome" | "tour";

export function Onboarding({ route, children }: { route: string; children: ReactNode }) {
  const [stage, setStage] = useState<Stage>("off");

  // Open by itself once, but never over a checkout link someone came to pay.
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(DONE_KEY) === "done";
    } catch {
      seen = true;
    }
    if (!seen && route !== "pay") {
      const t = setTimeout(() => setStage("welcome"), 700);
      return () => clearTimeout(t);
    }
    // Only on first arrival in the app.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(DONE_KEY, "done");
    } catch {
      /* private mode: it just shows again next time */
    }
    setStage("off");
  }, []);

  const ctx = useMemo(() => ({ start: () => setStage("welcome") }), []);

  return (
    <TourCtx.Provider value={ctx}>
      {children}
      <AnimatePresence>
        {stage === "welcome" && (
          <Welcome
            key="welcome"
            onSkip={finish}
            onTour={() => {
              if (route !== "home") go("home");
              setStage("tour");
            }}
          />
        )}
      </AnimatePresence>
      {stage === "tour" && <Tour onDone={finish} />}
    </TourCtx.Provider>
  );
}

// ── Welcome: three cards ─────────────────────────────────────────────────────

const SLIDES: { mood: Mood; fill: number; title: string; body: string; art: () => ReactNode }[] = [
  {
    mood: "hello",
    fill: 0.2,
    title: "Hi, I'm Cap.",
    body: "I keep subscriptions honest. On Tab you approve an exact amount once, and a contract on Stellar makes sure no merchant can ever take more than that.",
    art: () => <ApproveArt />,
  },
  {
    mood: "happy",
    fill: 0.4,
    title: "Every tab has a ceiling.",
    body: "You choose how many payments a plan may take. It charges at most once per period, skips months it missed instead of back-billing, and cancelling releases whatever is left.",
    art: () => <CeilingArt />,
  },
  {
    mood: "point",
    fill: 0.55,
    title: "Two accounts, ready to go.",
    body: "This browser holds a demo customer and a demo merchant, both funded with free testnet XLM. Switch between Subscribe and Sell to play both sides, or connect your own Stellar wallet.",
    art: () => <AccountsArt />,
  },
];

function Welcome({ onSkip, onTour }: { onSkip: () => void; onTour: () => void }) {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    primary.current?.focus();
  }, [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
      if (e.key === "ArrowRight") setI((k) => Math.min(SLIDES.length - 1, k + 1));
      if (e.key === "ArrowLeft") setI((k) => Math.max(0, k - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

  return (
    <motion.div
      className="fixed inset-0 z-[80] grid place-items-center bg-[#050608]/70 p-4 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.5, ease }}
        className="tab-glass relative w-full max-w-[460px] overflow-hidden rounded-[32px] bg-[#111215]/80 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.9)]"
      >
        <div className="relative z-10 px-7 pt-7 pb-6 sm:px-9">
          <button onClick={onSkip} className="absolute top-5 right-5 grid size-9 place-items-center rounded-full text-mute transition hover:bg-white/[0.06] hover:text-ink" aria-label="Close">
            <X className="size-4" />
          </button>

          <div className="flex justify-center pt-2">
            <Mascot size={112} mood={s.mood} fill={s.fill} />
          </div>

          <div className="relative mt-5 min-h-[208px]">
            <AnimatePresence mode="wait">
              <motion.div key={i} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.3, ease }} className="text-center">
                <h2 id="welcome-title" className="display text-[34px]">
                  {s.title}
                </h2>
                <p className="mx-auto mt-3 max-w-[23rem] text-[14.5px] leading-relaxed text-ink-2">{s.body}</p>
                <div className="mt-5 flex justify-center">{s.art()}</div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden>
            {SLIDES.map((_, k) => (
              <motion.span key={k} animate={{ width: k === i ? 22 : 6, opacity: k === i ? 1 : 0.35 }} className="h-1.5 rounded-full bg-lime" />
            ))}
          </div>

          <div className="mt-6 flex items-center gap-2">
            {i > 0 ? (
              <button className="btn-line h-12 px-4" onClick={() => setI(i - 1)} aria-label="Back">
                <ArrowLeft className="size-4" />
              </button>
            ) : (
              <button className="h-12 px-3 text-[13.5px] text-mute transition hover:text-ink" onClick={onSkip}>
                Skip
              </button>
            )}
            <button ref={primary} className="btn-ink h-12 flex-1 text-[15px]" onClick={() => (last ? onTour() : setI(i + 1))}>
              {last ? "Show me around" : "Next"} <ArrowRight className="size-4" />
            </button>
          </div>
          {last && (
            <button className="mt-3 w-full text-center text-[13px] text-mute transition hover:text-ink" onClick={onSkip}>
              I'll explore on my own
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function ApproveArt() {
  return (
    <div className="flex items-center gap-2 rounded-full bg-black/30 py-1.5 pr-4 pl-1.5 text-[12.5px] ring-1 ring-white/[0.07]">
      <span className="rounded-full bg-lime px-2.5 py-1 font-medium whitespace-nowrap text-paper">Approve 72 XLM</span>
      <span className="whitespace-nowrap text-mute">6 × 12 XLM, then it stops</span>
    </div>
  );
}

function CeilingArt() {
  return (
    <div className="flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-2 ring-1 ring-white/[0.07]">
      {Array.from({ length: 6 }, (_, k) => (
        <motion.span
          key={k}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 + k * 0.08 }}
          className={`h-6 w-4 rounded-[5px] ${k < 4 ? "bg-gradient-to-b from-[#e4ff8f] to-[#9ed418]" : "bg-white/[0.07] ring-1 ring-white/10"}`}
        />
      ))}
      <span className="ml-1 h-6 w-[3px] rounded-full bg-coral shadow-[0_0_10px_rgb(255_111_94/0.7)]" />
      <span className="ml-1 text-[12px] text-coral">cap</span>
    </div>
  );
}

function AccountsArt() {
  return (
    <div className="flex items-center gap-2">
      {[
        ["Subscriber", "pays"],
        ["Merchant", "collects"],
      ].map(([a, b], k) => (
        <motion.div
          key={a}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + k * 0.1 }}
          className="rounded-[14px] bg-black/30 px-3.5 py-2 text-left ring-1 ring-white/[0.07]"
        >
          <div className="text-[13px] text-ink">{a}</div>
          <div className="text-[11.5px] text-mute">{b} · 10,000 XLM</div>
        </motion.div>
      ))}
    </div>
  );
}

// ── Tour: a spotlight that walks the dashboard ───────────────────────────────

type TourStep = { key: string; title: string; body: string; mood?: Mood };

const STEPS: TourStep[] = [
  { key: "nav-home", title: "Your dashboard", body: "Numbers, a payments chart and recent activity for the side you're on." },
  { key: "nav-plans", title: "Plans", body: "Every plan on the contract. Open one, pick how many payments it may take, and subscribe with one signature." },
  { key: "nav-me", title: "My tabs", body: "What each subscription has taken, the most it can still take, and a cancel button that releases the rest." },
  { key: "nav-merchant", title: "Merchant desk", body: "The other side: publish plans, share checkout links, and collect what's due by hand or with auto-collect." },
  { key: "role", title: "Subscribe or sell", body: "Two sides of Tab. Subscribe shows plans and your tabs; Sell shows the merchant desk. The menu and the dashboard change with it.", mood: "think" },
  { key: "network", title: "Live from testnet", body: "The latest ledger and the contract this app talks to. Click to inspect it in the explorer." },
  { key: "account", title: "Your account", body: "Who signs: the demo accounts or your own wallet. Your balance and free testnet XLM live here too." },
  { key: "dash", title: "You're set.", body: "Best first move: subscribe to the 1-minute live demo, then come back here and watch a charge land every minute.", mood: "happy" },
];

type Rect = { top: number; left: number; width: number; height: number };

function visibleTarget(key: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function Tour({ onDone }: { onDone: () => void }) {
  const live = useLive();
  const [n, setN] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [steps, setSteps] = useState<TourStep[]>([]);
  const nextBtn = useRef<HTMLButtonElement>(null);

  // Work out which steps have something on screen (the page may still be rendering).
  useEffect(() => {
    const t = setTimeout(() => setSteps(STEPS.filter((s) => visibleTarget(s.key))), 450);
    return () => clearTimeout(t);
  }, []);

  const step = steps[n];

  // Follow the target: it can move as the page settles, scrolls or resizes.
  useLayoutEffect(() => {
    if (!step) return;
    let raf = 0;
    const el = visibleTarget(step.key);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const measure = () => {
      const e = visibleTarget(step.key);
      if (e) {
        const r = e.getBoundingClientRect();
        setRect((old) =>
          old && Math.abs(old.top - r.top) < 0.5 && Math.abs(old.left - r.left) < 0.5 && Math.abs(old.width - r.width) < 0.5 && Math.abs(old.height - r.height) < 0.5
            ? old
            : { top: r.top, left: r.left, width: r.width, height: r.height },
        );
      }
      raf = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(raf);
  }, [step]);

  useEffect(() => {
    nextBtn.current?.focus();
  }, [n, steps.length]);

  const last = n === steps.length - 1;
  const next = useCallback(() => (last ? onDone() : setN((k) => k + 1)), [last, onDone]);
  const back = () => setN((k) => Math.max(0, k - 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") setN((k) => Math.max(0, k - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, onDone]);

  // The live demo plan for the last step's button, if this network has one.
  const demo = live.plans.find((p) => isListed(p) && p.active && Number(p.period) <= 300);

  if (!step || !rect) return <div className="fixed inset-0 z-[80]" />;

  const pad = 8;
  const hole = { top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 };
  const card = placeCard(hole);

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {/* click shield */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {/* spotlight */}
      <motion.div
        className="pointer-events-none absolute rounded-[20px] ring-2 ring-lime/80"
        style={{ boxShadow: "0 0 0 9999px rgb(5 6 8 / 0.74), 0 0 0 6px rgb(200 255 61 / 0.12), 0 0 48px rgb(200 255 61 / 0.35)" }}
        initial={false}
        animate={hole}
        transition={{ type: "spring", stiffness: 220, damping: 30 }}
      />
      {/* card */}
      <motion.div
        className="absolute w-[min(360px,calc(100vw-24px))]"
        initial={false}
        animate={{ top: card.top, left: card.left }}
        transition={{ type: "spring", stiffness: 220, damping: 30 }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={step.key}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease }}
            className="tab-glass rounded-[24px] bg-[#111215]/85 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)]"
          >
            <div className="relative z-10 flex gap-3 p-4 pr-5">
              <Mascot size={60} mood={step.mood ?? "point"} fill={0.15 + (n / Math.max(1, steps.length - 1)) * 0.4} className="-mt-1 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 id="tour-title" className="text-[16px] font-semibold tracking-[-0.01em]">
                    {step.title}
                  </h3>
                  <span className="num shrink-0 text-[11px] text-faint">
                    {n + 1}/{steps.length}
                  </span>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{step.body}</p>
                <div className="mt-3.5 flex items-center gap-2">
                  {n > 0 && (
                    <button className="btn-line h-9 px-3" onClick={back} aria-label="Back">
                      <ArrowLeft className="size-3.5" />
                    </button>
                  )}
                  {last && demo ? (
                    <a
                      href={href(`pay/${demo.id}`)}
                      onClick={onDone}
                      className="btn-ink h-9 flex-1 px-4 text-[13px]"
                    >
                      Try the live demo <ArrowRight className="size-3.5" />
                    </a>
                  ) : (
                    <button ref={nextBtn} className="btn-ink h-9 flex-1 px-4 text-[13px]" onClick={next}>
                      {last ? (
                        <>
                          Done <Check className="size-3.5" />
                        </>
                      ) : (
                        <>
                          Next <ArrowRight className="size-3.5" />
                        </>
                      )}
                    </button>
                  )}
                  {!(last && demo) && (
                    <button className="h-9 shrink-0 px-2 text-[12.5px] text-mute transition hover:text-ink" onClick={onDone}>
                      {last ? "Close" : "Skip"}
                    </button>
                  )}
                </div>
                {last && demo && (
                  <button className="mt-2 text-[12px] text-mute transition hover:text-ink" onClick={onDone}>
                    Finish the tour
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/** Put the card beside the spotlight where it fits: right, then below, then above. */
function placeCard(h: Rect): { top: number; left: number } {
  const W = Math.min(360, window.innerWidth - 24);
  const H = 190;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampX = (x: number) => Math.max(12, Math.min(vw - W - 12, x));
  const clampY = (y: number) => Math.max(12, Math.min(vh - H - 12, y));
  if (h.left + h.width + 16 + W <= vw - 12) return { left: h.left + h.width + 16, top: clampY(h.top + h.height / 2 - H / 2) };
  if (h.top + h.height + 16 + H <= vh - 12) return { left: clampX(h.left + h.width / 2 - W / 2), top: h.top + h.height + 16 };
  return { left: clampX(h.left + h.width / 2 - W / 2), top: clampY(h.top - H - 16) };
}
