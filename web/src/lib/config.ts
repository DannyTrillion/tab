import { networks } from "tab-client";

export const NETWORK_PASSPHRASE = networks.testnet.networkPassphrase;
export const RPC_URL = import.meta.env.VITE_RPC_URL ?? "https://soroban-testnet.stellar.org";
export const TAB_CONTRACT = import.meta.env.VITE_TAB_CONTRACT ?? networks.testnet.contractId;
export const FRIENDBOT = "https://friendbot.stellar.org";
export const EXPLORER = "https://stellar.expert/explorer/testnet";

/** Native XLM's Stellar Asset Contract on testnet. No trustline needed, so demo accounts just work. */
export const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

/** Test stablecoin issued by scripts/demo-token.sh (a classic asset behind its SAC, like USDC). */
export const TUSD_SAC = "CCXZT7RK3JGMFBGIZWVQ5GCHXQHONOFTQQYMJSTEFSKGNQBJQ473HNXE";

export const KNOWN_TOKENS: Record<string, { symbol: string; decimals: number }> = {
  [XLM_SAC]: { symbol: "XLM", decimals: 7 },
  [TUSD_SAC]: { symbol: "TUSD", decimals: 7 },
};

export const PERIODS: { label: string; seconds: number }[] = [
  { label: "1 minute (demo)", seconds: 60 },
  { label: "5 minutes (demo)", seconds: 300 },
  { label: "Daily", seconds: 86_400 },
  { label: "Weekly", seconds: 7 * 86_400 },
  { label: "Monthly (30 days)", seconds: 30 * 86_400 },
  { label: "Yearly (365 days)", seconds: 365 * 86_400 },
];

/**
 * Plans #1-#9 on the shared testnet contract were made by our own browser tests while
 * building Tab. They stay on chain (nothing can delete them) but are left out of the
 * public price list. Browser-test plans made later are named "E2E plan …" and skipped too, as are
 * the throwaway plans `pnpm --filter tab-agent demo` publishes ("Agent demo: …").
 * Plans in other tokens are left out as well: the demo accounts only hold XLM, so their
 * checkout would fail for a visitor. A merchant always sees their own plans on the Merchant desk.
 */
const DEV_PLANS = TAB_CONTRACT === "CCHFTIUH65UGYF63K7G4ZME7NAX7HREZCRWEYNAZUMJOIPILVHHGQJU7" ? 9 : 0;
export const isListed = (p: { id: bigint; name: string; token: string }) =>
  Number(p.id) > DEV_PLANS && p.token === XLM_SAC && !/^(E2E plan \d+$|Agent demo: )/.test(p.name);

/** Public source repository. Set VITE_REPO_URL to point a fork at its own repo; links hide when empty. */
export const REPO_URL: string = import.meta.env.VITE_REPO_URL ?? "https://github.com/DannyTrillion/tab";
