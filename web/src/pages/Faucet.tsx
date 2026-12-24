import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowUpRight, Check, Droplets, Loader2 } from "lucide-react";
import { Head, Panel, ease, fmt, xlm } from "../components/app";
import { Glass } from "../components/Glass";
import { Mark } from "../components/kit";
import { explain, faucet, type FaucetResult } from "../lib/chain";
import { EXPLORER, FRIENDBOT } from "../lib/config";
import { short } from "../lib/format";
import { useWallet } from "../lib/wallet";

type Run = { state: "idle" } | { state: "busy"; step: string } | { state: "done"; result: FaucetResult } | { state: "error"; message: string };

/** One run of the faucet for one address, with its progress. */
function useFaucet(after?: () => void) {
  const [run, setRun] = useState<Run>({ state: "idle" });
  const go = async (address: string) => {
    setRun({ state: "busy", step: "Starting…" });
    try {
      const result = await faucet(address, (step) => setRun({ state: "busy", step }));
      setRun({ state: "done", result });
      after?.();
    } catch (e) {
      setRun({ state: "error", message: explain(e) });
    }
  };
  return { run, go, reset: () => setRun({ state: "idle" }) };
}

function Status({ run }: { run: Run }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {run.state !== "idle" && (
        <motion.div
          key={run.state}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease }}
          className="mt-4 text-[13px]"
          aria-live="polite"
        >
          {run.state === "busy" && (
            <span className="inline-flex items-center gap-2 text-ink-2">
              <Loader2 className="size-4 animate-spin" /> {run.step}
            </span>
          )}
          {run.state === "done" && (
            <span className="inline-flex flex-wrap items-center gap-2 text-lime">
              <Check className="size-4" /> 10,000 test XLM sent.
              {run.result.hash && (
                <a className="inline-flex items-center gap-0.5 text-mute underline-offset-2 hover:text-ink hover:underline" href={`${EXPLORER}/tx/${run.result.hash}`} target="_blank" rel="noreferrer">
                  View transaction <ArrowUpRight className="size-3.5" />
                </a>
              )}
            </span>
          )}
          {run.state === "error" && <span className="text-coral">{run.message}</span>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Faucet() {
  const w = useWallet();
  const mine = useFaucet(w.refresh);
  const other = useFaucet();
  const [addr, setAddr] = useState("");
  const label = w.role === "wallet" ? "Your wallet" : w.role === "merchant" ? "Demo merchant" : "Demo customer";
  const busy = mine.run.state === "busy";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Head
        eyebrow="Stellar testnet"
        title="Faucet"
        sub="Free test XLM for trying Tab. It has no real value and only exists on testnet. Tap once and 10,000 XLM lands in the account you're using, as often as you need."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Glass radius={34} bezel={28} strength={40} className="p-6 sm:p-8">
          <div className="relative z-10">
            <div className="flex items-center gap-3">
              {w.address && <Mark seed={w.address} size={44} />}
              <div className="min-w-0 leading-tight">
                <div className="text-[15px] font-medium">{label}</div>
                <div className="num truncate text-[12.5px] text-mute">{w.address ? short(w.address, 6) : "No account yet"}</div>
              </div>
            </div>

            <div className="mt-8 text-[13px] text-mute">Balance</div>
            <div data-balance className="display mt-1 text-[clamp(2.6rem,5vw,3.6rem)] leading-none">
              {w.funded === false ? "0" : w.xlm === null ? "…" : fmt(xlm(w.xlm))}
              <span className="ml-2 text-[18px] font-medium tracking-normal text-mute">XLM</span>
            </div>

            <button
              className="btn-ink mt-8 h-14 w-full gap-2 text-[15.5px] sm:w-auto sm:px-8"
              disabled={!w.address || busy}
              onClick={() => w.address && void mine.go(w.address)}
            >
              {busy ? <Loader2 className="size-5 animate-spin" /> : <Droplets className="size-5" />}
              Get 10,000 test XLM
            </button>
            <Status run={mine.run} />

            {w.role === "wallet" && (
              <p className="mt-6 text-[12.5px] leading-relaxed text-mute">
                Make sure your wallet is set to <span className="text-ink-2">Testnet</span>, or it will show your mainnet balance instead.
              </p>
            )}
          </div>
        </Glass>

        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-6">
          <Panel title="Fund any address">
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (addr.trim()) void other.go(addr.trim());
              }}
            >
              <input
                className="input num"
                placeholder="G… testnet address"
                spellCheck={false}
                autoComplete="off"
                value={addr}
                onChange={(e) => {
                  setAddr(e.target.value);
                  if (other.run.state !== "busy") other.reset();
                }}
              />
              <button className="btn-line h-11" disabled={!addr.trim() || other.run.state === "busy"}>
                <Droplets className="size-4" /> Send 10,000 XLM
              </button>
            </form>
            <Status run={other.run} />
          </Panel>

          <Panel title="How it works">
            <ul className="grid gap-2.5 text-[13px] leading-relaxed text-ink-2">
              <li>New accounts are created and funded by Stellar's friendbot.</li>
              <li>Friendbot only funds an account once, so for an existing account Tab funds a fresh one and merges it into yours in a single transaction.</li>
              <li>
                Prefer the source?{" "}
                <a className="text-ink underline-offset-2 hover:underline" href={`${FRIENDBOT}?addr=${w.address ?? ""}`} target="_blank" rel="noreferrer">
                  Friendbot
                </a>{" "}
                or the{" "}
                <a className="text-ink underline-offset-2 hover:underline" href="https://lab.stellar.org/account/fund?$=network$id=testnet" target="_blank" rel="noreferrer">
                  Stellar Lab
                </a>
                .
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
