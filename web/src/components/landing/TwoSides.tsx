import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Glass } from "../Glass";
import { Tube } from "../kit";
import { href } from "../../lib/router";

const ease = [0.2, 0.7, 0.2, 1] as const;

const SUBSCRIBER = [
  "Pick the most payments a merchant can ever take. The approval is exactly that, nothing open-ended.",
  "Never charged early, twice, or for months you missed.",
  "Cancel in one signature. The unused allowance comes back in the same transaction.",
  "Your money stays in your wallet until each charge. Tab never holds it.",
];

const MERCHANT = [
  "Publish a plan in one signature and share its checkout link.",
  "Each charge goes straight from the customer's wallet to yours.",
  "Anyone can trigger a due charge: your keeper, a cron job, or the dashboard.",
  "Free trials, any period, native XLM or any SEP-41 token.",
];

export function TwoSides() {
  return (
    <section id="sides" className="mx-auto w-full max-w-[66rem] scroll-mt-28 px-5 py-28">
      <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.8, ease }}
          className="display text-[clamp(2.6rem,5.4vw,4.4rem)]"
        >
          Fair to both sides.
        </motion.h2>
        <p className="max-w-[24rem] text-[15.5px] leading-relaxed text-ink-2 md:pb-2">
          Subscribers get a limit they control. Merchants get paid on schedule without holding anyone's card.
        </p>
      </div>

      <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <Side
          i={0}
          who="If you subscribe"
          title="You set the ceiling."
          points={SUBSCRIBER}
          cta={{ label: "Browse plans", to: "plans" }}
          visual={<SubscriberVisual />}
        />
        <Side
          i={1}
          who="If you sell"
          title="You get paid on time."
          points={MERCHANT}
          cta={{ label: "Open the merchant desk", to: "merchant" }}
          visual={<MerchantVisual />}
        />
      </div>
    </section>
  );
}

function Side({ i, who, title, points, cta, visual }: { i: number; who: string; title: string; points: string[]; cta: { label: string; to: string }; visual: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, delay: i * 0.1, ease }}
      className="h-full"
    >
      <Glass radius={34} bezel={30} strength={40} className="h-full p-6 sm:p-8">
        <div className="relative z-10 flex h-full flex-col">
          <div className="text-[14px] text-mute">{who}</div>
          <h3 className="display mt-2 text-[clamp(2rem,3.4vw,2.7rem)]">{title}</h3>
          <div className="mt-7">{visual}</div>
          <ul className="mt-7 space-y-3.5">
            {points.map((p) => (
              <li key={p} className="flex gap-3 text-[14.5px] leading-relaxed text-ink-2">
                <span className="mt-[3px] grid size-[18px] shrink-0 place-items-center rounded-full bg-lime/15 ring-1 ring-lime/30">
                  <Check className="size-3 text-lime" strokeWidth={3} />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <a href={href(cta.to)} className="btn-line mt-8 h-11 self-start px-5">
            {cta.label}
          </a>
        </div>
      </Glass>
    </motion.div>
  );
}

/** Two tabs as they appear in My tabs: what's been taken, and where it stops. */
function SubscriberVisual() {
  const tabs = [
    { name: "Darkroom Pro", price: "12 XLM / month", paid: 3, max: 12 },
    { name: "Bean Club coffee", price: "3 XLM / week", paid: 5, max: 6 },
  ];
  return (
    <div className="space-y-2.5">
      {tabs.map((t, k) => (
        <div key={t.name} className="rounded-[20px] bg-black/25 px-4 py-3.5 ring-1 ring-white/[0.06]">
          <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
            <span className="font-medium">{t.name}</span>
            <span className="num text-[12px] text-ink-2">
              {t.paid}/{t.max}
            </span>
          </div>
          <div className="mt-0.5 flex justify-between text-[12px] text-mute">
            <span>{t.price}</span>
            <span>can never take more than {t.max}</span>
          </div>
          <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 + k * 0.2 }}>
            <Tube paid={t.paid} max={t.max} className="mt-3" />
          </motion.div>
        </div>
      ))}
    </div>
  );
}

/** A due charge and the keeper line that collected it. */
function MerchantVisual() {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3 rounded-[20px] bg-black/25 px-4 py-3.5 ring-1 ring-white/[0.06]">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-medium">Darkroom Pro · tab #12</div>
          <div className="text-[12px] text-mute">payment 4 of 12 is due</div>
        </div>
        <motion.span
          animate={{ boxShadow: ["0 0 0 0 rgb(200 255 61 / 0)", "0 0 0 6px rgb(200 255 61 / 0.12)", "0 0 0 0 rgb(200 255 61 / 0)"] }}
          transition={{ duration: 2.4, repeat: Infinity }}
          className="btn-ink pointer-events-none h-8 px-3.5 text-[12px]"
        >
          Collect 12 XLM
        </motion.span>
      </div>
      <div className="rounded-[20px] bg-black/35 px-4 py-3.5 font-mono text-[11.5px] leading-relaxed ring-1 ring-white/[0.06]">
        <div className="text-faint">10:42:07 keeper pass: 1 due</div>
        <div className="text-lime">10:42:12 tab #12 charged 12 XLM → your wallet</div>
        <div className="text-coral">10:42:30 tab #12 refused by the contract: not due</div>
      </div>
    </div>
  );
}
