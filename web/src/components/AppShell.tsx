import { motion } from "motion/react";
import { useId, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  LayoutGrid,
  ListChecks,
  Store,
  Tags,
} from "lucide-react";
import { EXPLORER, TAB_CONTRACT } from "../lib/config";
import { short } from "../lib/format";
import { useLive } from "../lib/live";
import { href } from "../lib/router";
import { useWallet, type Role } from "../lib/wallet";
import { Glass } from "./Glass";
import { LiveDot } from "./kit";
import { AccountMenu, Logo } from "./Shell";
import { Onboarding, useTour } from "./onboarding/Onboarding";
import { Mascot } from "./onboarding/Mascot";

type Item = { path: string; label: string; icon: typeof LayoutGrid };
const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ path: "home", label: "Dashboard", icon: LayoutGrid }] },
  {
    title: "Subscribe",
    items: [
      { path: "plans", label: "Plans", icon: Tags },
      { path: "me", label: "My tabs", icon: ListChecks },
    ],
  },
  {
    title: "Sell",
    items: [{ path: "merchant", label: "Merchant desk", icon: Store }],
  },
];

const TITLES: Record<string, string> = {
  home: "Dashboard",
  plans: "Plans",
  me: "My tabs",
  merchant: "Merchant desk",
  pay: "Checkout",
};

const isOn = (route: string, path: string) =>
  route === path || (path === "plans" && route === "pay");

/** The app: a full-height glass sidebar, a slim top bar, and the page using the full width. */
export function AppShell({
  route,
  children,
}: {
  route: string;
  children: ReactNode;
}) {
  return (
    <Onboarding route={route}>
    <div className="min-h-dvh">
      <Sidebar route={route} />
      <div className="lg:pl-[284px]">
        <TopBar route={route} />
        <main className="mx-auto w-full max-w-[1500px] px-4 pt-2 pb-32 sm:px-6 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>
    </div>
    </Onboarding>
  );
}

function Sidebar({ route }: { route: string }) {
  return (
    <aside className="fixed inset-y-3 left-3 z-40 hidden w-[264px] lg:block">
      <Glass
        radius={30}
        bezel={26}
        strength={34}
        className="flex h-full flex-col p-4"
      >
        <div className="relative z-10 flex h-full flex-col">
          <div className="px-2 pt-2 pb-6">
            <Logo />
          </div>

          <nav className="space-y-6">
            {GROUPS.map((g, gi) => (
              <div key={gi}>
                {g.title && (
                  <div className="mb-1.5 px-3 text-[12px] text-faint">
                    {g.title}
                  </div>
                )}
                <ul className="space-y-0.5">
                  {g.items.map((it) => {
                    const on = isOn(route, it.path);
                    const Icon = it.icon;
                    return (
                      <li key={it.path}>
                        <a
                          href={href(it.path)}
                          data-tour={`nav-${it.path}`}
                          className={`relative flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-[14px] transition ${on ? "text-ink" : "text-mute hover:bg-white/[0.04] hover:text-ink"}`}
                        >
                          {on && (
                            <motion.span
                              layoutId="side-pill"
                              className="absolute inset-0 rounded-[14px] bg-white/[0.09] shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]"
                              transition={{
                                type: "spring",
                                stiffness: 420,
                                damping: 36,
                              }}
                            />
                          )}
                          <Icon
                            className={`relative size-[17px] ${on ? "text-lime" : ""}`}
                            strokeWidth={1.8}
                          />
                          <span className="relative">{it.label}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="mt-auto space-y-3">
            <div>
              <div className="mb-1.5 px-3 text-[12px] text-faint">
                Acting as
              </div>
              <RoleSwitch />
            </div>
            <Network />
            <div className="flex items-center justify-between">
              <a
                href={href("")}
                className="flex items-center gap-2 px-3 py-1.5 text-[13px] text-mute transition hover:text-ink"
              >
                <ArrowLeft className="size-3.5" /> Back to site
              </a>
              <TourButton />
            </div>
          </div>
        </div>
      </Glass>
    </aside>
  );
}

export function RoleSwitch({ className = "" }: { className?: string }) {
  const w = useWallet();
  // Several switches can be mounted at once (sidebar, top bar, dashboard on phones).
  // Each needs its own layoutId: a shared one made page exits wait forever.
  const pill = `role-pill-${useId()}`;
  const opts: [Role, string][] = [
    ["customer", "Subscriber"],
    ["merchant", "Merchant"],
    ...(w.walletAddress ? ([["wallet", "Wallet"]] as [Role, string][]) : []),
  ];
  return (
    <div
      data-tour="role"
      className={`flex rounded-full bg-black/30 p-1 ring-1 ring-white/[0.07] ${className}`}
    >
      {opts.map(([r, label]) => {
        const on = w.role === r;
        return (
          <button
            key={r}
            onClick={() => w.setRole(r)}
            className={`relative flex-1 rounded-full px-3 py-1.5 text-[13px] transition ${on ? "text-ink" : "text-mute hover:text-ink"}`}
          >
            {on && (
              <motion.span
                layoutId={pill}
                className="absolute inset-0 rounded-full bg-white/[0.11] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Network() {
  const { ledger, counts, ready } = useLive();
  return (
    <a
      href={`${EXPLORER}/contract/${TAB_CONTRACT}`}
      target="_blank"
      rel="noreferrer"
      data-tour="network"
      className="group block rounded-[18px] bg-black/25 px-3.5 py-3 ring-1 ring-white/[0.06] transition hover:ring-white/15"
    >
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="flex items-center gap-2 text-ink-2">
          <LiveDot /> Stellar testnet
        </span>
        <ArrowUpRight className="size-3.5 text-faint transition group-hover:text-ink" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
        <div>
          <div className="text-faint">Ledger</div>
          <div className="num text-ink-2">
            {ledger ? ledger.toLocaleString("en-US") : "…"}
          </div>
        </div>
        <div>
          <div className="text-faint">Tabs opened</div>
          <div className="num text-ink-2">{ready ? counts.subs : "…"}</div>
        </div>
      </div>
      <div className="num mt-2 truncate text-[11px] text-faint">
        {short(TAB_CONTRACT, 6)}
      </div>
    </a>
  );
}

function TopBar({ route }: { route: string }) {
  return (
    <div className="sticky top-0 z-30 bg-gradient-to-b from-paper via-paper/85 to-transparent px-3 pt-3 pb-4 sm:px-5 lg:px-8">
      <div className="mx-auto flex h-[56px] max-w-[1500px] items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="lg:hidden">
            <Logo />
          </span>
          <span className="hidden text-[13.5px] text-mute lg:inline">
            App <span className="mx-1.5 text-faint">/</span>{" "}
            <span className="text-ink">{TITLES[route] ?? "Tab"}</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="lg:hidden">
            <TourButton compact />
          </span>
          <RoleSwitch className="hidden sm:flex lg:hidden" />
          <div data-tour="account">
            <AccountMenu />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Replays the welcome and the tour. */
function TourButton({ compact = false }: { compact?: boolean }) {
  const { start } = useTour();
  return (
    <button
      onClick={start}
      title="Take the tour"
      className={`group flex items-center gap-1.5 rounded-full text-[12.5px] text-mute transition hover:text-ink ${compact ? "size-11 justify-center bg-white/[0.04] ring-1 ring-white/10" : "py-1 pr-3 pl-1.5 hover:bg-white/[0.04]"}`}
    >
      <Mascot size={compact ? 26 : 22} fill={0.3} />
      {!compact && "Tour"}
    </button>
  );
}
