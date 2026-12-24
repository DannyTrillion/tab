import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChevronDown, Droplets, Loader2, LogOut, Wallet } from "lucide-react";
import { EXPLORER, REPO_URL, TAB_CONTRACT, XLM_SAC } from "../lib/config";
import { amount, short } from "../lib/format";
import { href, scrollToId } from "../lib/router";
import { useWallet } from "../lib/wallet";
import { Glass } from "./Glass";
import { Mark } from "./kit";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <a href={href("")} className={`flex items-center gap-2 text-[19px] font-semibold tracking-[-0.04em] ${className}`} aria-label="Tab home">
      <LogoMark />
      tab
    </a>
  );
}

/** A capsule filled with lime up to a hard stop: the product in one glyph. */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="1.5" y="7" width="21" height="10" rx="5" fill="none" stroke="rgb(255 255 255 / .35)" strokeWidth="1.2" />
      <rect x="3" y="8.5" width="12.5" height="7" rx="3.5" fill="#c8ff3d" />
      <rect x="18" y="3.5" width="1.6" height="17" rx=".8" fill="#eef0f2" />
    </svg>
  );
}

const LINKS = [
  ["home", "Dashboard"],
  ["plans", "Plans"],
  ["merchant", "Merchant"],
  ["me", "My tabs"],
] as const;

const SECTIONS = [
  ["how", "How it works"],
  ["try", "Try it"],
  ["live", "Live"],
  ["developers", "Developers"],
] as const;

function Bar({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <Glass as="header" radius={999} bezel={18} strength={30} className="pointer-events-auto mx-auto flex h-[60px] max-w-[66rem] items-center justify-between gap-4 pr-2 pl-5">
        {children}
      </Glass>
    </div>
  );
}

/** The landing page: a story, so no account controls; one way into the app. */
export function LandingNav() {
  return (
    <Bar>
      <div className="relative z-10 flex items-center gap-8">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} onClick={scrollToId(id)} className="rounded-full px-3.5 py-1.5 text-[14px] text-mute transition hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
      </div>
      <a href={href("home")} className="btn-ink relative z-10 h-11 px-5">
        Open app <ArrowRight className="size-4" />
      </a>
    </Bar>
  );
}

export function MobileTabs({ route }: { route: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
      <Glass as="nav" radius={999} bezel={16} strength={24} className="grid grid-cols-4 p-1.5">
        {LINKS.map(([path, label]) => {
          const on = route === path || (path === "plans" && route === "pay");
          return (
            <a key={path} href={href(path)} data-tour={`nav-${path}`} className={`relative z-10 rounded-full py-2.5 text-center text-[13px] ${on ? "font-medium text-ink" : "text-mute"}`}>
              {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-white/[0.09]" />}
              <span className="relative">{label}</span>
            </a>
          );
        })}
      </Glass>
    </div>
  );
}

const WALLETS_HINT = "Varial (Freighter) · xBull · Albedo · Lobstr · Hana";

/** The account menu answers one question: who signs? Demo accounts or your wallet. */
export function AccountMenu() {
  const w = useWallet();
  const [open, setOpen] = useState(false);
  const wallet = w.role === "wallet";
  const label = wallet ? "My wallet" : w.side === "sell" ? "Demo merchant" : "Demo customer";
  const card = (on: boolean) => `flex w-full items-center gap-3 rounded-[16px] p-2.5 text-left transition ${on ? "bg-white/[0.07] ring-1 ring-white/10" : "hover:bg-white/[0.04]"}`;
  const dot = (on: boolean) => (
    <span className={`grid size-4 shrink-0 place-items-center rounded-full ring-1 ${on ? "ring-lime" : "ring-white/25"}`}>{on && <span className="size-2 rounded-full bg-lime" />}</span>
  );

  return (
    <div className="relative">
      <button className="btn-line h-11 gap-2.5 pr-3.5 pl-1.5" onClick={() => setOpen((o) => !o)}>
        {w.address ? <Mark seed={w.address} size={32} /> : <span className="size-8 rounded-full bg-paper-2" />}
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-[12.5px] font-medium">{label}</span>
          <span className="num block text-[11px] text-mute">{w.address ? short(w.address) : "—"}</span>
        </span>
        {w.busy ? <Loader2 className="size-3.5 animate-spin text-mute" /> : <ChevronDown className={`size-3.5 text-mute transition ${open ? "rotate-180" : ""}`} />}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="tab-glass absolute top-full right-0 z-50 mt-3 max-h-[calc(100dvh-96px)] w-[min(340px,calc(100vw-24px))] origin-top-right overflow-y-auto overscroll-contain rounded-[24px] bg-paper/90 p-2"
            >
              <div className="px-3 pt-2 pb-2.5 text-[13px] font-medium text-ink">Sign with</div>

              <button className={card(!wallet)} onClick={() => { w.setAccount("demo"); setOpen(false); }}>
                {dot(!wallet)}
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium">Demo accounts</div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-mute">Made for you in this browser and funded for free. Two keys, one per side.</div>
                  <div className="mt-2 grid gap-1 text-[11.5px]">
                    {(["customer", "merchant"] as const).map((r) => (
                      <div key={r} className="flex items-center gap-2">
                        <Mark seed={w.demoAddress(r)} size={18} />
                        <span className="text-ink-2">{r === "customer" ? "Subscribe" : "Sell"}</span>
                        <span className="num ml-auto text-faint">{short(w.demoAddress(r))}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </button>

              {w.walletAddress ? (
                <div className="mt-1 flex items-center gap-1">
                  <button className={card(wallet)} onClick={() => { w.setAccount("wallet"); setOpen(false); }}>
                    {dot(wallet)}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium">My wallet</div>
                      <div className="mt-0.5 text-[11.5px] text-mute">Signs on both sides</div>
                    </div>
                    <span className="num text-[11px] text-faint">{short(w.walletAddress)}</span>
                  </button>
                  <button className="rounded-[16px] p-3 text-mute transition hover:bg-signal-wash hover:text-signal-ink" title="Disconnect wallet" onClick={() => void w.disconnectWallet()}>
                    <LogOut className="size-4" />
                  </button>
                </div>
              ) : (
                <button
                  className="mt-1 flex w-full items-center gap-3 rounded-[16px] p-2.5 text-left transition hover:bg-white/[0.04]"
                  onClick={() => {
                    setOpen(false);
                    void w.connectWallet().catch(() => {});
                  }}
                >
                  <span className="grid size-8 place-items-center rounded-full ring-1 ring-rule">
                    <Wallet className="size-4 text-ink-2" />
                  </span>
                  <div>
                    <div className="text-[13.5px] font-medium">Connect a wallet</div>
                    <div className="text-[11.5px] text-mute">{WALLETS_HINT}</div>
                  </div>
                </button>
              )}

              <div className="mt-2 border-t border-rule px-3 pt-3 pb-1.5">
                <div className="leader text-[13px]">
                  <span className="text-mute">{label} balance</span>
                  <span className="num text-ink">{w.funded === false ? "0 XLM" : w.xlm === null ? "…" : amount(w.xlm, XLM_SAC)}</span>
                </div>
                <a
                  href={href("faucet")}
                  onClick={() => setOpen(false)}
                  className="mt-2.5 flex h-9 items-center justify-center gap-1.5 rounded-full bg-lime/12 text-[12.5px] font-medium text-lime ring-1 ring-lime/30 transition hover:bg-lime/20"
                >
                  <Droplets className="size-3.5" /> Get free test XLM
                </a>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Footer() {
  const col = "space-y-2.5 text-[13.5px]";
  const link = "block text-ink-2 transition hover:text-ink";
  return (
    <footer className="mx-auto w-full max-w-[66rem] px-5 pt-10 pb-28 md:pb-12">
      <div className="grid gap-10 border-t border-white/[0.07] pt-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-[18rem] text-[13px] leading-relaxed text-mute">Subscriptions that can't overcharge. A contract on Stellar with no admin key and no custody.</p>
        </div>
        <div className={col}>
          <div className="mb-3 font-medium text-ink">App</div>
          <a className={link} href={href("home")}>Dashboard</a>
          <a className={link} href={href("plans")}>Plans</a>
          <a className={link} href={href("me")}>My tabs</a>
          <a className={link} href={href("merchant")}>Merchant desk</a>
        </div>
        <div className={col}>
          <div className="mb-3 font-medium text-ink">Learn</div>
          {SECTIONS.map(([id, label]) => (
            <a key={id} className={link} href={`#${id}`} onClick={scrollToId(id)}>
              {label}
            </a>
          ))}
          {REPO_URL && <a className={link} href={REPO_URL} target="_blank" rel="noreferrer">Source ↗</a>}
        </div>
        <div className={col}>
          <div className="mb-3 font-medium text-ink">Network</div>
          <a className={`num ${link}`} href={`${EXPLORER}/contract/${TAB_CONTRACT}`} target="_blank" rel="noreferrer">
            {short(TAB_CONTRACT, 6)} ↗
          </a>
          <span className="block text-mute">Stellar testnet</span>
          <span className="block text-mute">Built for Stellar Hacks: Full Orbit</span>
        </div>
      </div>
    </footer>
  );
}
