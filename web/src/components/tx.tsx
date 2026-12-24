import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Check, ExternalLink, Loader2, X } from "lucide-react";
import { explain, type Signer, type TxResult } from "../lib/chain";
import { EXPLORER } from "../lib/config";
import { useLive } from "../lib/live";
import { useWallet } from "../lib/wallet";

/**
 * Every write goes through `run`. It hands the action a signer that reports when the
 * wallet is asked to sign, so the tracker can show the real stages:
 *   simulate → sign → submit → confirmed (with tx link)   or a one-line reason it failed.
 */
type Stage = "simulate" | "sign" | "submit" | "done" | "error";
type Job = { id: number; title: string; stage: Stage; detail?: string; hash?: string; celebrate?: boolean };
type Run = <T>(title: string, fn: (signer: Signer) => Promise<TxResult<T>>, opts?: { celebrate?: boolean }) => Promise<T | undefined>;

const Ctx = createContext<Run | null>(null);
const STEPS: { key: Stage; label: string }[] = [
  { key: "simulate", label: "Simulate" },
  { key: "sign", label: "Sign" },
  { key: "submit", label: "Submit" },
  { key: "done", label: "Confirmed" },
];

export function TxProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const { signer, refresh: refreshWallet } = useWallet();
  const { refresh: refreshLive } = useLive();

  const patch = (id: number, p: Partial<Job>) => setJobs((all) => all.map((j) => (j.id === id ? { ...j, ...p } : j)));
  const drop = (id: number, ms: number) => setTimeout(() => setJobs((all) => all.filter((j) => j.id !== id)), ms);

  const run: Run = useCallback(
    async (title, fn, opts) => {
      const id = Date.now() + Math.random();
      setJobs((all) => [...all.slice(-2), { id, title, stage: "simulate" }]);
      if (!signer) {
        patch(id, { stage: "error", detail: "Pick an account first (top right)." });
        drop(id, 6000);
        return undefined;
      }
      const tracked: Signer = {
        address: signer.address,
        signTransaction: async (xdr, o) => {
          patch(id, { stage: "sign" });
          const r = await signer.signTransaction(xdr, o);
          patch(id, { stage: "submit" });
          return r;
        },
      };
      try {
        const r = await fn(tracked);
        patch(id, { stage: "done", hash: r.hash, celebrate: opts?.celebrate });
        drop(id, 8000);
        refreshWallet();
        refreshLive();
        return r.value;
      } catch (e) {
        console.error(e);
        patch(id, { stage: "error", detail: explain(e) });
        drop(id, 11000);
        return undefined;
      }
    },
    [signer, refreshWallet, refreshLive],
  );

  return (
    <Ctx.Provider value={run}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-20 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-3 md:bottom-6">
        <AnimatePresence initial={false}>
          {jobs.map((j) => (
            <motion.div
              key={j.id}
              data-tx={j.stage}
              data-title={j.title}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}
              className="tab-glass pointer-events-auto rounded-[22px] shadow-[0_20px_60px_-20px_rgb(0_0_0/0.8)] backdrop-blur-2xl"
            >
              <div className="relative z-10 px-4 py-3.5">
                <div className="flex items-start gap-3">
                  <StatusIcon stage={j.stage} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] leading-snug font-medium">{j.title}</div>
                    <div className={`mt-0.5 text-[12.5px] ${j.stage === "error" ? "text-coral" : j.stage === "done" ? "text-lime" : "text-mute"}`}>
                      {j.stage === "error" ? "Not sent" : j.stage === "done" ? "Confirmed on Stellar" : `${STEPS.find((s) => s.key === j.stage)?.label}…`}
                    </div>
                  </div>
                </div>
                {j.stage === "error" ? (
                  <div className="mt-3 rounded-[14px] bg-coral/[0.08] px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-2 ring-1 ring-coral/20">{j.detail}</div>
                ) : (
                  <Steps stage={j.stage} />
                )}
                {j.hash && (
                  <a
                    className="num mt-2.5 flex items-center justify-between rounded-[12px] px-1 text-[11.5px] text-mute transition hover:text-ink"
                    href={`${EXPLORER}/tx/${j.hash}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span>tx {j.hash.slice(0, 10)}…{j.hash.slice(-6)}</span>
                    <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

function StatusIcon({ stage }: { stage: Stage }) {
  if (stage === "done")
    return (
      <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 18 }} className="grid size-7 shrink-0 place-items-center rounded-full bg-lime text-paper">
        <Check className="size-4" strokeWidth={3} />
      </motion.span>
    );
  if (stage === "error")
    return (
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-coral/15 text-coral ring-1 ring-coral/30">
        <X className="size-4" strokeWidth={2.5} />
      </span>
    );
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/[0.06] ring-1 ring-white/10">
      <Loader2 className="size-4 animate-spin text-ink-2" />
    </span>
  );
}

/** Simulate → sign → submit → confirmed, as four segments that fill in lime. */
function Steps({ stage }: { stage: Stage }) {
  const at = stage === "done" ? STEPS.length : STEPS.findIndex((s) => s.key === stage);
  return (
    <div className="mt-3">
      <div className="grid grid-cols-4 gap-1">
        {STEPS.map((s, i) => (
          <div key={s.key} className="h-1 overflow-hidden rounded-full bg-white/[0.08]">
            <motion.div
              className="h-full rounded-full bg-lime"
              initial={false}
              animate={{ width: i < at ? "100%" : i === at ? "55%" : "0%", opacity: i === at ? 0.6 : 1 }}
              transition={{ duration: 0.4 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-4 gap-1 text-[10.5px]">
        {STEPS.map((s, i) => (
          <span key={s.key} className={i <= at ? "text-ink-2" : "text-faint"}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function useTx(): Run {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTx outside TxProvider");
  return v;
}
