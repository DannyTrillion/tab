import { AnimatePresence, motion } from "motion/react";
import { EmptyNote } from "./components/app";
import { LiquidBg } from "./components/LiquidBg";
import { AppShell } from "./components/AppShell";
import { Footer, LandingNav, MobileTabs } from "./components/Shell";
import { TxProvider } from "./components/tx";
import { LiveProvider } from "./lib/live";
import { href, useRoute } from "./lib/router";
import { WalletProvider } from "./lib/wallet";
import { Checkout } from "./pages/Checkout";
import { Dashboard } from "./pages/Dashboard";
import { Faucet } from "./pages/Faucet";
import { Home } from "./pages/Home";
import { Me } from "./pages/Me";
import { Merchant } from "./pages/Merchant";
import { Plans } from "./pages/Plans";

function Page({ parts }: { parts: string[] }) {
  const [page, arg] = parts;
  switch (page) {
    case undefined:
      return <Home />;
    case "home":
      return <Dashboard />;
    case "plans":
      return <Plans />;
    case "merchant":
      return <Merchant />;
    case "me":
      return <Me />;
    case "faucet":
      return <Faucet />;
    case "pay":
      return arg && /^\d+$/.test(arg) ? (
        <Checkout key={arg} id={arg} />
      ) : (
        <Missing />
      );
    default:
      return <Missing />;
  }
}

function Missing() {
  return (
    <div className="mx-auto max-w-xl pt-10">
      <EmptyNote
        title="Page not found"
        action={
          <a className="btn-ink h-11 px-5" href={href("")}>
            Back to Tab
          </a>
        }
      >
        That link doesn't point anywhere we know.
      </EmptyNote>
    </div>
  );
}

function Frame() {
  const parts = useRoute();
  const route = parts[0] ?? "";
  const landing = parts.length === 0;
  const page = (
    <AnimatePresence mode="wait">
      <motion.div
        key={parts.join("/")}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
      >
        <Page parts={parts} />
      </motion.div>
    </AnimatePresence>
  );
  return (
    <>
      <LiquidBg dim={!landing} />
      <div className="relative z-10">
        {landing ? (
          <>
            <LandingNav />
            <main>{page}</main>
            <Footer />
          </>
        ) : (
          <>
            <AppShell route={route}>{page}</AppShell>
            <MobileTabs route={route} />
          </>
        )}
      </div>
    </>
  );
}

export default function App() {
  return (
    <WalletProvider>
      <LiveProvider>
        <TxProvider>
          <Frame />
        </TxProvider>
      </LiveProvider>
    </WalletProvider>
  );
}
