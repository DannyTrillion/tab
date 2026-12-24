import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Glass } from "../Glass";
import { EXPLORER, REPO_URL, TAB_CONTRACT } from "../../lib/config";

const ease = [0.2, 0.7, 0.2, 1] as const;

type Snippet = { key: string; label: string; file: string; lang: "rust" | "ts" | "sh"; code: string };

/** Excerpts from the repo, trimmed for width. Keep them in step with the real files. */
const SNIPPETS: Snippet[] = [
  {
    key: "contract",
    label: "Contract",
    file: "contracts/tab/src/lib.rs",
    lang: "rust",
    code: `pub fn collect(env: Env, sub_id: u64) -> i128 {
    let mut sub = load_sub(&env, sub_id);
    let mut plan = load_plan(&env, sub.plan_id);
    if sub.status != Status::Active {
        panic_with_error!(&env, Error::NotActive);
    }
    if !plan.active {
        panic_with_error!(&env, Error::PlanInactive);
    }
    let now = env.ledger().timestamp();
    if now < sub.next_due {
        panic_with_error!(&env, Error::NotDue);
    }
    // One period, straight from the subscriber to the merchant.
    // Missed periods are skipped, never billed.
    charge(&env, &mut plan, &mut sub, now);
    save(&env, &Key::Sub(sub_id), &sub);
    plan.amount
}`,
  },
  {
    key: "client",
    label: "TypeScript",
    file: "packages/tab-client",
    lang: "ts",
    code: `import { Client, networks } from "tab-client";

const tab = new Client({
  ...networks.testnet,
  rpcUrl: "https://soroban-testnet.stellar.org",
  publicKey, signTransaction,
});

// One signature: the first payment, plus an
// allowance of exactly 6 × the plan's price.
const tx = await tab.subscribe({
  subscriber: publicKey,
  plan_id: 10n,
  max_periods: 6,
});
const { result: tabId } = await tx.signAndSend();`,
  },
  {
    key: "keeper",
    label: "Keeper",
    file: "packages/keeper/keeper.mjs",
    lang: "sh",
    code: `# Collect every due tab on your plans, every 15 seconds.
MERCHANT_SECRET=S... pnpm --filter tab-keeper start

# Or one pass, from cron.
MERCHANT_SECRET=S... ONCE=1 pnpm --filter tab-keeper start

# collect() is permissionless: any funded key can run this.
# The contract refuses anything early, capped or cancelled.`,
  },
  {
    key: "run",
    label: "Run it",
    file: "terminal",
    lang: "sh",
    code: `# The app, against the contract already on testnet.
# No keys, no environment variables.
pnpm install && pnpm dev        # http://localhost:5173

# Contract unit tests.
cargo test

# The whole flow from the Stellar CLI.
./scripts/setup.sh && pnpm demo`,
  },
];

const FACTS: [string, string][] = [
  ["No admin key", "No owner, no upgrade function, no pause switch over your tabs. Only the merchant can pause their own plan."],
  ["No custody", "Money moves wallet to wallet with transfer_from. The contract never holds a balance."],
  ["Permissionless collect", "Anyone can trigger a due charge. Every rule is checked on chain, so who calls it doesn't matter."],
  ["17 unit tests", "Caps, skipped periods, trials, cancels, renewals, refusals, and 200 random schedules, run with cargo test."],
];

export function Developers() {
  const [tab, setTab] = useState(SNIPPETS[0].key);
  const s = SNIPPETS.find((x) => x.key === tab)!;
  const [copied, setCopied] = useState(false);

  return (
    <section id="developers" className="mx-auto w-full max-w-[66rem] scroll-mt-28 px-5 py-28">
      <div className="grid items-end gap-6 md:grid-cols-[1fr_auto]">
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.8, ease }}
          className="display text-[clamp(2.6rem,5.4vw,4.4rem)]"
        >
          Build on it.
        </motion.h2>
        <p className="max-w-[25rem] text-[15.5px] leading-relaxed text-ink-2 md:pb-2">
          Tab is a public contract with a typed client. Put a capped checkout in your own app, or run the whole thing locally in one command.
        </p>
      </div>

      <div className="mt-14 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.8, ease }}>
          <Glass radius={30} bezel={26} strength={36} className="overflow-hidden">
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-3 py-2.5">
                <div className="scrollbar-none flex overflow-x-auto">
                  {SNIPPETS.map((x) => (
                    <button
                      key={x.key}
                      onClick={() => setTab(x.key)}
                      className={`relative shrink-0 rounded-full px-3.5 py-1.5 text-[13px] transition ${tab === x.key ? "text-ink" : "text-mute hover:text-ink"}`}
                    >
                      {tab === x.key && (
                        <motion.span
                          layoutId="dev-tab"
                          className="absolute inset-0 rounded-full bg-white/[0.1] shadow-[inset_0_1px_0_rgb(255_255_255/0.16)]"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        />
                      )}
                      <span className="relative">{x.label}</span>
                    </button>
                  ))}
                </div>
                <button
                  className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] text-mute transition hover:text-ink"
                  onClick={() => {
                    void navigator.clipboard.writeText(s.code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1400);
                  }}
                >
                  {copied ? <Check className="size-3.5 text-lime" /> : <Copy className="size-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="bg-black/40">
                <div className="px-5 pt-3 font-mono text-[11px] text-faint">{s.file}</div>
                <AnimatePresence mode="wait">
                  <motion.pre
                    key={s.key}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="scrollbar-none h-[400px] overflow-auto px-5 pt-2 pb-5 font-mono text-[12.5px] leading-[1.7]"
                  >
                    <Code code={s.code} lang={s.lang} />
                  </motion.pre>
                </AnimatePresence>
              </div>
            </div>
          </Glass>
        </motion.div>

        <div className="space-y-3">
          {FACTS.map(([k, v], i) => (
            <motion.div
              key={k}
              initial={{ opacity: 0, x: 16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ duration: 0.6, delay: i * 0.07, ease }}
              className="rounded-[22px] bg-black/25 px-5 py-4 ring-1 ring-white/[0.07]"
            >
              <div className="text-[15px] font-medium">{k}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-mute">{v}</p>
            </motion.div>
          ))}
          <div className="flex flex-wrap gap-2 pt-2">
            {REPO_URL && (
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn-ink h-11 px-5">
                Source on GitHub
              </a>
            )}
            <a href={`${EXPLORER}/contract/${TAB_CONTRACT}`} target="_blank" rel="noreferrer" className="btn-line h-11 px-5">
              Contract on Stellar Expert
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── A small highlighter: enough for these four snippets, no dependency. ──────

const KEYWORDS: Record<Snippet["lang"], RegExp> = {
  rust: /\b(pub|fn|let|mut|if|return|self|Self|u64|u32|i128|Env)\b/,
  ts: /\b(import|from|const|await|new|return|async)\b/,
  sh: /\b(pnpm|cargo)\b/,
};

function Code({ code, lang }: { code: string; lang: Snippet["lang"] }) {
  const comment = lang === "sh" ? "#" : "//";
  return (
    <>
      {code.split("\n").map((line, i) => {
        const at = line.indexOf(comment);
        const body = at >= 0 ? line.slice(0, at) : line;
        const note = at >= 0 ? line.slice(at) : "";
        return (
          <div key={i} className="min-h-[1.7em] whitespace-pre">
            {tokens(body, lang)}
            {note && <span className="text-faint italic">{note}</span>}
          </div>
        );
      })}
    </>
  );
}

function tokens(text: string, lang: Snippet["lang"]) {
  const parts = text.split(/("[^"]*"|\b\d+n?\b|[A-Za-z_][A-Za-z0-9_]*!?)/);
  return parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith('"')) return <span key={i} className="text-lime">{p}</span>;
    if (/^\d+n?$/.test(p)) return <span key={i} className="text-[#ffb38a]">{p}</span>;
    if (KEYWORDS[lang].test(p) && new RegExp(`^${KEYWORDS[lang].source}$`).test(p)) return <span key={i} className="text-[#9db4ff]">{p}</span>;
    if (/^[A-Z]/.test(p) || p.endsWith("!")) return <span key={i} className="text-ink">{p}</span>;
    return <span key={i} className="text-ink-2">{p}</span>;
  });
}
