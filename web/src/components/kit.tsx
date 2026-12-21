import { animate, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { EXPLORER } from "../lib/config";
import { amount, short } from "../lib/format";
import { useNow } from "../lib/hooks";
import type { Plan, TabEvent } from "../lib/chain";

// ── Small signals ───────────────────────────────────────────────────────────

/** "On air": the one place the signal colour means live. */
export function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative flex size-2 ${className}`}>
      <span className="absolute inset-0 animate-ping rounded-full bg-signal opacity-50" />
      <span className="relative size-2 rounded-full bg-signal" />
    </span>
  );
}

/** Numbers that count up to their value once they are on screen. */
export function Count({ value, format = (n: number) => Math.round(n).toLocaleString("en-US"), className = "" }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, value, { duration: 0.9, ease: [0.2, 0.7, 0.2, 1] });
    return c.stop;
  }, [value, inView, mv]);
  return (
    <motion.span ref={ref} className={`num ${className}`}>
      {text}
    </motion.span>
  );
}

/** A live "4:12" / "3h 05m" / "2d 4h" that ticks every second. */
export function Countdown({ to, className = "" }: { to: number; className?: string }) {
  const now = useNow();
  const d = to - now;
  if (d <= 0) return <span className={`num text-lime ${className}`}>due now</span>;
  const h = Math.floor(d / 3600);
  const m = Math.floor((d % 3600) / 60);
  const s = Math.floor(d % 60);
  const days = Math.floor(h / 24);
  const txt = days > 0 ? `${days}d ${h % 24}h` : h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(s).padStart(2, "0")}`;
  return <span className={`num ${className}`}>{txt}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`shimmer rounded-[4px] bg-paper-2 ${className}`} />;
}

// ── Identity: a deterministic seal per address ───────────────────────────────

function h(s: string, salt: number) {
  let x = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return (x >>> 0) / 4294967295;
}

/** A 5×5 mirrored seal, printed in ink. Same address, same mark, everywhere. */
export function Mark({ seed, size = 32, className = "" }: { seed: string; size?: number; className?: string }) {
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++)
      if (h(seed, y * 3 + x) > 0.5) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
  return (
    <svg viewBox="0 0 7 7" width={size} height={size} className={`shrink-0 rounded-[30%] bg-white/[0.05] ring-1 ring-white/10 ${className}`} aria-hidden>
      {cells.map(([x, y], i) => (
        <rect key={i} x={x + 1} y={y + 1} width="1" height="1" fill="#d9dde2" />
      ))}
    </svg>
  );
}

export function Addr({ value, mark = false, link = true, className = "" }: { value: string; mark?: boolean; link?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const kind = value.startsWith("C") ? "contract" : "account";
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {mark && <Mark seed={value} size={20} />}
      <span className="num text-[12.5px] text-ink-2">{short(value, 4)}</span>
      <button
        className="text-faint transition hover:text-ink"
        title="Copy address"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
      >
        {copied ? <Check className="size-3 text-ink" /> : <Copy className="size-3" />}
      </button>
      {link && (
        <a className="text-faint transition hover:text-ink" href={`${EXPLORER}/${kind}/${value}`} target="_blank" rel="noreferrer" title="Open in Stellar Expert" onClick={(e) => e.stopPropagation()}>
          <ExternalLink className="size-3" />
        </a>
      )}
    </span>
  );
}

// ── Events ───────────────────────────────────────────────────────────────────

export const EVENT_LABEL: Record<TabEvent["kind"], string> = {
  charged: "Charged",
  subscribed: "Subscribed",
  plan_created: "New plan",
  cancelled: "Cancelled",
  plan_updated: "Plan updated",
};

export function eventText(e: TabEvent, planById: Map<string, Plan>): { title: string; value?: string } {
  const plan = "planId" in e ? planById.get(e.planId.toString()) : undefined;
  switch (e.kind) {
    case "charged":
      return { title: `${plan?.name ?? `Plan #${e.planId}`} · tab #${e.subId}`, value: amount(e.amount, plan?.token ?? "") };
    case "subscribed":
      return { title: `${short(e.subscriber)} → ${plan?.name ?? `plan #${e.planId}`}`, value: `cap ${e.maxPeriods}` };
    case "plan_created":
      return { title: plan?.name ?? `Plan #${e.planId}`, value: amount(e.amount, e.token) };
    case "cancelled":
      return { title: `Tab #${e.subId}`, value: `by ${short(e.by)}` };
    case "plan_updated":
      return { title: plan?.name ?? `Plan #${e.planId}`, value: e.active ? "resumed" : "paused" };
  }
}

// ── The cap tube: the hero's vessel at list size ─────────────────────────────

/** Lime fills the tube one payment at a time and stops at the cap. */
export function Tube({ paid, max, status = "active", className = "" }: { paid: number; max: number; status?: "active" | "cancelled" | "completed"; className?: string }) {
  const pct = max ? Math.min(1, paid / max) * 100 : 0;
  return (
    <div className={`relative h-3.5 overflow-hidden rounded-full bg-black/45 shadow-[inset_0_1px_4px_rgb(0_0_0/0.6)] ring-1 ring-white/10 ${className}`} role="img" aria-label={`${paid} of ${max} payments made`}>
      {status === "cancelled" && (
        <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgb(255_111_94/0.35)_0_1px,transparent_1px_5px)]" style={{ left: `${pct}%` }} />
      )}
      <motion.div
        className="absolute inset-y-[2px] left-[2px] rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `calc(${pct}% - 4px)` }}
        transition={{ type: "spring", stiffness: 90, damping: 16 }}
        style={{
          background: status === "cancelled" ? "linear-gradient(180deg,#d9dde2,#9aa0a8)" : "linear-gradient(180deg,#e4ff8f,#c8ff3d 45%,#9ed418)",
          boxShadow: "inset 0 1px 0 rgb(255 255 255 / .55)",
        }}
      />
      {max <= 24 &&
        Array.from({ length: max - 1 }, (_, i) => <span key={i} className="absolute inset-y-[3px] w-px bg-black/25" style={{ left: `${((i + 1) / max) * 100}%` }} />)}
    </div>
  );
}
