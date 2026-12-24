import type { ReactNode } from "react";
import { Boxes, Coins, Hexagon, Wallet } from "lucide-react";
import { LiveDot } from "../kit";
import { useLive } from "../../lib/live";

/**
 * What Tab plugs into, scrolling under the hero. Only things that are actually wired up:
 * the five wallets registered with Stellar Wallets Kit in lib/wallet.tsx, and SEP-41 tokens.
 * Logos are the kit's own wallet icons, stored in /public/logos.
 */
const WALLETS = [
  { name: "Varial", src: "logos/varial.png" },
  { name: "xBull", src: "logos/xbull.png" },
  { name: "Albedo", src: "logos/albedo.png" },
  { name: "LOBSTR", src: "logos/lobstr.png" },
  { name: "Hana", src: "logos/hana.png" },
];

export function Marquee() {
  const { counts, ready } = useLive();
  const items: ReactNode[] = [
    <Item key="live" icon={<LiveDot />}>
      <span className="num text-ink">{ready ? counts.plans : "…"}</span> plans live on testnet
    </Item>,
    ...WALLETS.map((w) => (
      <Item key={w.name} icon={<img src={`${import.meta.env.BASE_URL}${w.src}`} alt="" className="size-7 rounded-[8px] object-cover grayscale transition duration-300 group-hover:grayscale-0" />}>
        {w.name}
      </Item>
    )),
    <Item key="xlm" icon={<Glyph><Coins className="size-4" /></Glyph>}>Native XLM</Item>,
    <Item key="sep41" icon={<Glyph><Hexagon className="size-4" /></Glyph>}>Any SEP-41 token</Item>,
    <Item key="swk" icon={<Glyph><Wallet className="size-4" /></Glyph>}>Stellar Wallets Kit</Item>,
    <Item key="soroban" icon={<Glyph><Boxes className="size-4" /></Glyph>}>Soroban contract</Item>,
  ];

  return (
    <div className="relative lg:col-span-2">
      <div className="mb-4 text-center text-[13px] text-mute">Pay from the wallet you already use. Charge in any Stellar token.</div>
      <div
        className="group/m relative overflow-hidden py-1 [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]"
        aria-label="Works with Varial (formerly Freighter), xBull, Albedo, LOBSTR and Hana wallets, native XLM and any SEP-41 token"
      >
        <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-3 group-hover/m:[animation-play-state:paused] motion-reduce:animate-none">
          {/* Two copies so the loop is seamless; the second is hidden from screen readers. */}
          <div className="flex gap-3">{items}</div>
          <div className="flex gap-3" aria-hidden>
            {items}
          </div>
        </div>
      </div>
    </div>
  );
}

function Item({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="group flex h-12 shrink-0 items-center gap-3 rounded-full bg-white/[0.035] pr-5 pl-2.5 text-[14px] whitespace-nowrap text-ink-2 ring-1 ring-white/[0.07] backdrop-blur-xl transition hover:bg-white/[0.07] hover:text-ink">
      <span className="grid size-7 place-items-center">{icon}</span>
      {children}
    </div>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return <span className="grid size-7 place-items-center rounded-[8px] bg-white/[0.06] text-ink-2 ring-1 ring-white/10 transition group-hover:text-lime">{children}</span>;
}
