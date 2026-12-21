import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { Glass } from "../Glass";
import { href } from "../../lib/router";

const ease = [0.2, 0.7, 0.2, 1] as const;

/** The last word: one sentence and the two ways in. */
export function Closing() {
  return (
    <section id="start" className="mx-auto w-full max-w-[66rem] scroll-mt-28 px-5 pt-16 pb-8">
      <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.9, ease }}>
        <Glass radius={40} bezel={34} strength={44} className="overflow-hidden px-6 py-14 sm:px-14 sm:py-20">
          <div className="relative z-10 grid items-center gap-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h2 className="display text-[clamp(2.8rem,5.6vw,4.6rem)]">
                Put a ceiling
                <br className="hidden sm:block" /> on&nbsp;it.
              </h2>
              <p className="mt-6 max-w-[28rem] text-[16px] leading-relaxed text-ink-2">
                Two demo accounts are waiting in the app, already funded with testnet XLM. Subscribe as one, collect as the other, and try to make the contract pay out more than you agreed.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <a href={href("home")} className="btn-ink h-[52px] px-6 text-[15px]">
                  Open the app <ArrowRight className="size-4" />
                </a>
                <a href={href("plans")} className="btn-line h-[52px] px-6 text-[15px]">
                  Browse plans
                </a>
              </div>
            </div>
            <Ceiling />
          </div>
        </Glass>
      </motion.div>
    </section>
  );
}

/** Payments rise toward a fixed line and stop there. */
function Ceiling() {
  // Running total of payments: it climbs to the cap and the last two attempts never land.
  const bars = [0.17, 0.33, 0.5, 0.67, 0.83, 1, 1, 1];
  return (
    <div className="relative mx-auto h-[220px] w-full max-w-[360px]" aria-hidden>
      <div className="absolute inset-x-0 top-[31px] flex items-center gap-2">
        <span className="h-[2px] flex-1 rounded-full bg-coral shadow-[0_0_14px_rgb(255_111_94/0.7)]" />
        <span className="text-[11.5px] text-coral">your cap</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex h-[180px] items-end gap-2.5">
        {bars.map((h, i) => {
                    return (
            <motion.div
              key={i}
              initial={{ height: 0 }}
              whileInView={{ height: `${h * 100}%` }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 + i * 0.12, duration: 0.7, ease }}
              className={`flex-1 rounded-[8px] ${i > 5 ? "bg-white/[0.06] ring-1 ring-white/10 ring-inset" : "bg-gradient-to-b from-[#e4ff8f] to-[#9ed418] shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]"}`}
            />
          );
        })}
      </div>
    </div>
  );
}
