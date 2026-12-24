import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Keypair, contract } from "tab-client";
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { Networks } from "@creit.tech/stellar-wallets-kit/types";
import { VarialModule } from "@creit.tech/stellar-wallets-kit/modules/varial";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { LobstrModule } from "@creit.tech/stellar-wallets-kit/modules/lobstr";
import { HanaModule } from "@creit.tech/stellar-wallets-kit/modules/hana";
import { balance, fund, isFunded, type Signer } from "./chain";
import { NETWORK_PASSPHRASE, XLM_SAC } from "./config";

/**
 * Two kinds of account:
 *  - Demo accounts: a "merchant" and a "customer" key kept in this browser and funded by
 *    friendbot, so anyone (judges included) can try both sides with zero setup. Testnet only.
 *  - A real wallet through Stellar Wallets Kit (Varial, formerly Freighter; xBull, Albedo, Lobstr, Hana).
 */
/**
 * Two separate choices:
 *  - side: are you subscribing (paying) or selling (publishing plans and collecting)?
 *  - account: who signs, a demo account kept in this browser or your own wallet?
 * With demo accounts each side has its own key (a merchant can't subscribe to its own
 * plans), so `role` names the account actually in use: "customer", "merchant" or "wallet".
 */
export type Side = "subscribe" | "sell";
export type AccountKind = "demo" | "wallet";
export type Role = "merchant" | "customer" | "wallet";

type State = {
  side: Side;
  setSide: (s: Side) => void;
  account: AccountKind;
  setAccount: (a: AccountKind) => void;
  /** The account in use, derived from side and account. */
  role: Role;
  signer: Signer | null;
  address: string | null;
  funded: boolean | null;
  xlm: bigint | null;
  busy: boolean;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => Promise<void>;
  walletAddress: string | null;
  demoAddress: (r: "merchant" | "customer") => string;
  ensureFunded: () => Promise<void>;
  refresh: () => void;
};

const Ctx = createContext<State | null>(null);

const KEY = (r: string) => `tab.demo.${r}`;

function demoKeypair(role: "merchant" | "customer"): Keypair {
  const saved = localStorage.getItem(KEY(role));
  if (saved) return Keypair.fromSecret(saved);
  const kp = Keypair.random();
  localStorage.setItem(KEY(role), kp.secret());
  return kp;
}

let kitReady = false;
function initKit() {
  if (kitReady) return;
  StellarWalletsKit.init({
    // Varial is the wallet formerly called Freighter (the kit's "freighter" module is an alias for it).
    modules: [new VarialModule(), new xBullModule(), new AlbedoModule(), new LobstrModule(), new HanaModule()],
    network: Networks.TESTNET,
  });
  kitReady = true;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  // Older builds stored a single "tab.role"; read it once so returning visitors keep their choice.
  const legacy = localStorage.getItem("tab.role") as Role | null;
  const [side, setSideState] = useState<Side>(() => (localStorage.getItem("tab.side") as Side) || (legacy === "merchant" ? "sell" : "subscribe"));
  const [account, setAccountState] = useState<AccountKind>(() => (localStorage.getItem("tab.account") as AccountKind) || (legacy === "wallet" ? "wallet" : "demo"));
  const [walletAddress, setWalletAddress] = useState<string | null>(() => localStorage.getItem("tab.wallet"));
  const [funded, setFunded] = useState<boolean | null>(null);
  const [xlm, setXlm] = useState<bigint | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const keys = useMemo(() => ({ merchant: demoKeypair("merchant"), customer: demoKeypair("customer") }), []);
  const role: Role = account === "wallet" && walletAddress ? "wallet" : side === "sell" ? "merchant" : "customer";

  const signer: Signer | null = useMemo(() => {
    if (role === "wallet") {
      if (!walletAddress) return null;
      initKit();
      return {
        address: walletAddress,
        signTransaction: (xdr: string) =>
          StellarWalletsKit.signTransaction(xdr, { networkPassphrase: NETWORK_PASSPHRASE, address: walletAddress }),
      };
    }
    const kp = keys[role];
    const { signTransaction } = contract.basicNodeSigner(kp, NETWORK_PASSPHRASE);
    return { address: kp.publicKey(), signTransaction: (xdr: string) => signTransaction(xdr) };
  }, [role, walletAddress, keys]);

  const address = signer?.address ?? null;

  const setSide = useCallback((s: Side) => {
    localStorage.setItem("tab.side", s);
    setSideState(s);
  }, []);
  const setAccount = useCallback((a: AccountKind) => {
    localStorage.setItem("tab.account", a);
    setAccountState(a);
  }, []);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    if (!address) {
      setFunded(null);
      setXlm(null);
      return;
    }
    (async () => {
      const ok = await isFunded(address);
      if (!live) return;
      setFunded(ok);
      setXlm(ok ? await balance(XLM_SAC, address) : 0n);
    })();
    return () => {
      live = false;
    };
  }, [address, tick]);

  const ensureFunded = useCallback(async () => {
    if (!address || funded) return;
    setBusy(true);
    try {
      await fund(address);
      // Read the new balance before flipping `funded`, so the UI never shows a funded account with 0 XLM.
      setXlm(await balance(XLM_SAC, address));
      setFunded(true);
    } finally {
      setBusy(false);
    }
  }, [address, funded]);

  // Demo accounts fund themselves the first time they are used.
  useEffect(() => {
    if (role !== "wallet" && funded === false && !busy) void ensureFunded().catch(() => {});
  }, [role, funded, busy, ensureFunded]);

  const connectWallet = async () => {
    initKit();
    const { address } = await StellarWalletsKit.authModal();
    localStorage.setItem("tab.wallet", address);
    setWalletAddress(address);
    setAccount("wallet");
  };

  const disconnectWallet = async () => {
    try {
      initKit();
      await StellarWalletsKit.disconnect();
    } catch {
      /* already disconnected */
    }
    localStorage.removeItem("tab.wallet");
    setWalletAddress(null);
    setAccount("demo");
  };

  const value: State = {
    side,
    setSide,
    account,
    setAccount,
    role,
    signer,
    address,
    funded,
    xlm,
    busy,
    connectWallet,
    disconnectWallet,
    walletAddress,
    demoAddress: (r) => keys[r].publicKey(),
    ensureFunded,
    refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): State {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}
