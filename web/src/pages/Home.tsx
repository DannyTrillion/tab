import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { HowItWorks } from "../components/landing/HowItWorks";
import { Overcharge } from "../components/landing/Overcharge";
import { TwoSides } from "../components/landing/TwoSides";
import { LiveNetwork } from "../components/landing/LiveNetwork";
import { Developers } from "../components/landing/Developers";
import { Closing } from "../components/landing/Closing";
import { Marquee } from "../components/landing/Marquee";
import { HeroLiquid } from "../components/landing/HeroLiquid";
import { href } from "../lib/router";

const ease = [0.2, 0.7, 0.2, 1] as const;
const wrap = "mx-auto w-full max-w-[66rem] px-5";

// ── Hero ─────────────────────────────────────────────────────────────────────

function useMedia(query: string) {
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const fn = () => setOn(m.matches);
    m.addEventListener("change", fn);
    return () => m.removeEventListener("change", fn);
  }, [query]);
  return on;
}

function Hero() {
  const wide = useMedia("(min-width: 1024px)");
  return (
    <section className={`${wrap} grid min-h-[calc(100svh-80px)] grid-cols-[minmax(0,1fr)] items-center gap-14 pt-10 pb-24 lg:max-w-[76rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,470px)] lg:gap-14 xl:gap-20`}>
      <div>
        <motion.h1
          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1, ease }}
          className="display text-[clamp(3.2rem,7.2vw,6.6rem)] lg:text-[clamp(3.6rem,6.1vw,6rem)]"
        >
          Subscriptions
          <br />
          that can’t
          <br />
          overcharge.
        </motion.h1>

        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15, ease }} className="mt-8 max-w-[31rem] text-[17.5px] leading-[1.6] text-ink-2">
          You approve an exact amount once. Tab pulls one payment per period until it runs out, and not a cent more. A contract on Stellar enforces it; nobody holds the
          money in between.
        </motion.p>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.25, ease }} className="mt-10 flex flex-wrap items-center gap-3">
          <a href={href("plans")} className="btn-ink h-[52px] px-6 text-[15px]">
            Start a subscription <ArrowRight className="size-4" />
          </a>
          <a href={href("merchant")} className="btn-line h-[52px] px-6 text-[15px]">
            Publish a plan
          </a>
        </motion.div>

      </div>

      {/* Desktop only: Tab explained with its own screens, liquid metal for the transitions. */}
      {wide && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, delay: 0.2, ease }} className="relative mx-auto w-full max-w-[470px]">
          <HeroLiquid />
        </motion.div>
      )}

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.6 }} className="self-end lg:col-span-2">
        <Marquee />
      </motion.div>
    </section>
  );
}

export function Home() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Overcharge />
      <TwoSides />
      <LiveNetwork />
      <Developers />
      <Closing />
    </>
  );
}
