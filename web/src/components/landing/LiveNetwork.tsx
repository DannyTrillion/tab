import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { Glass } from "../Glass";
import { Count, EVENT_LABEL, LiveDot, Skeleton, eventText } from "../kit";
import { EXPLORER, TAB_CONTRACT } from "../../lib/config";
import { relative } from "../../lib/format";
import { useNow } from "../../lib/hooks";
import { useLive } from "../../lib/live";

const ease = [0.2, 0.7, 0.2, 1] as const;

/** Real numbers and real events from the deployed contract, refreshed every few seconds. */
export function LiveNetwork() {
  const { counts, events, ledger, ready, planById } = useLive();
  const now = useNow();
  const charges = events.filter((e) => e.kind === "charged").length;
  const rows = events.slice(0, 7);

  const stats: { k: string; v: number | null; hint: string }[] = [
    { k: "Plans published", v: ready ? counts.plans : null, hint: "all time" },
    { k: "Tabs opened", v: ready ? counts.subs : null, hint: "all time" },
    { k: "Charges", v: ready ? charges : null, hint: "last 24 hours" },
  ];

  return (
    <section id="live" className="mx-auto w-full max-w-[66rem] scroll-mt-28 px-5 py-28">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-14">
        <div>
          <div className="flex items-center gap-2 text-[14px] text-ink-2">
            <LiveDot /> Stellar testnet
          </div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.8, ease }}
            className="display mt-4 text-[clamp(2.6rem,5vw,4.2rem)]"
          >
            Running right now.
          </motion.h2>
          <p className="mt-5 max-w-[26rem] text-[15.5px] leading-relaxed text-ink-2">
            These numbers and events are read from the deployed contract, not typed into this page. Every event opens its transaction in the explorer.
          </p>

          <dl className="mt-10 space-y-6">
            {stats.map((s) => (
              <div key={s.k} className="flex items-end justify-between gap-6 border-b border-white/[0.07] pb-4">
                <div>
                  <dt className="text-[14px] text-ink-2">{s.k}</dt>
                  <div className="text-[12px] text-faint">{s.hint}</div>
                </div>
                <dd className="display text-[48px] leading-none">{s.v === null ? "—" : <Count value={s.v} />}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 flex items-center justify-between text-[13px] text-mute">
            <span>Latest ledger</span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={ledger ?? 0} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="num text-ink">
                {ledger ? ledger.toLocaleString("en-US") : "…"}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.9, ease }}>
          <Glass radius={34} bezel={30} strength={40} className="p-5 sm:p-6">
            <div className="relative z-10">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-[16px] font-semibold tracking-[-0.01em]">Contract events</span>
                <span className="text-[12px] text-mute">last 24 hours · {ready ? events.length : "…"} events</span>
              </div>
              <ul className="space-y-1.5">
                {!ready &&
                  Array.from({ length: 6 }, (_, i) => (
                    <li key={i}>
                      <Skeleton className="h-[58px] rounded-[18px]" />
                    </li>
                  ))}
                {ready && rows.length === 0 && (
                  <li className="rounded-[18px] bg-black/25 px-4 py-8 text-center text-[13.5px] text-mute ring-1 ring-white/[0.06]">
                    Quiet day: no contract events in the last 24 hours. Open the app and make one.
                  </li>
                )}
                <AnimatePresence initial={false}>
                  {rows.map((e) => {
                    const t = eventText(e, planById);
                    const dot = e.kind === "charged" ? "bg-lime" : e.kind === "cancelled" ? "bg-coral" : "bg-white/50";
                    return (
                      <motion.li
                        key={`${e.tx}-${e.kind}-${e.ledger}`}
                        layout
                        initial={{ opacity: 0, y: -12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.45, ease }}
                      >
                        <a
                          href={`${EXPLORER}/tx/${e.tx}`}
                          target="_blank"
                          rel="noreferrer"
                          className="group flex items-center gap-3.5 rounded-[18px] bg-black/20 px-4 py-3 ring-1 ring-white/[0.05] transition hover:bg-black/35 hover:ring-white/15"
                        >
                          <span className={`size-2 shrink-0 rounded-full ${dot}`} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="text-[14px] text-ink">{EVENT_LABEL[e.kind]}</span>
                              <span className="num shrink-0 text-[12.5px] text-ink-2">{t.value}</span>
                            </div>
                            <div className="flex items-baseline justify-between gap-3 text-[12px] text-mute">
                              <span className="truncate">{t.title}</span>
                              <span className="shrink-0">{relative(e.at, now)}</span>
                            </div>
                          </div>
                          <ArrowUpRight className="size-3.5 shrink-0 text-faint transition group-hover:text-ink" />
                        </a>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
              <ContractLine />
            </div>
          </Glass>
        </motion.div>
      </div>
    </section>
  );
}

function ContractLine() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-black/30 px-4 py-3 ring-1 ring-white/[0.06]">
      <div className="min-w-0">
        <div className="text-[12px] text-mute">Contract</div>
        <div className="num truncate text-[12.5px] text-ink-2">{TAB_CONTRACT}</div>
      </div>
      <div className="flex gap-1.5">
        <button
          className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] text-ink-2 ring-1 ring-white/10 transition hover:text-ink hover:ring-white/25"
          onClick={() => {
            void navigator.clipboard.writeText(TAB_CONTRACT);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
        >
          {copied ? <Check className="size-3.5 text-lime" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
        <a
          href={`${EXPLORER}/contract/${TAB_CONTRACT}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] text-ink-2 ring-1 ring-white/10 transition hover:text-ink hover:ring-white/25"
        >
          Explorer <ArrowUpRight className="size-3.5" />
        </a>
      </div>
    </div>
  );
}
