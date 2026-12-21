import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { latestLedger, recentEvents, tab, type Plan, type Subscription, type TabEvent } from "./chain";

/**
 * One poller for the whole app: plans, recent subscriptions, contract events and the
 * ledger head. Everything (3D world, ticker, pages) reads from here, so navigation is
 * instant and nothing flashes a spinner after the first load.
 */
type Live = {
  ready: boolean;
  plans: Plan[];
  subs: Subscription[];
  events: TabEvent[];
  ledger: number | null;
  counts: { plans: number; subs: number };
  planById: Map<string, Plan>;
  refresh: () => void;
  error: string | null;
};

const Ctx = createContext<Live | null>(null);

export function LiveProvider({ children }: { children: ReactNode }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [events, setEvents] = useState<TabEvent[]>([]);
  const [ledger, setLedger] = useState<number | null>(null);
  const [counts, setCounts] = useState({ plans: 0, subs: 0 });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const c = await tab.counts();
      const [p, s, e] = await Promise.all([tab.allPlans(80), tab.recentSubs(150), recentEvents(120).catch(() => null)]);
      setCounts(c);
      setPlans(p);
      setSubs(s);
      if (e) setEvents(e);
      setReady(true);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 9000);
    return () => clearInterval(id);
  }, [load]);

  // Ledger head ticks faster: it's the heartbeat in the UI.
  useEffect(() => {
    let live = true;
    const tick = async () => {
      try {
        const l = await latestLedger();
        if (live) setLedger(l.sequence);
      } catch {
        /* keep last */
      }
    };
    void tick();
    const id = setInterval(tick, 3000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);

  const planById = useMemo(() => new Map(plans.map((p) => [p.id.toString(), p])), [plans]);

  const value = useMemo(
    () => ({ ready, plans, subs, events, ledger, counts, planById, refresh: () => void load(), error }),
    [ready, plans, subs, events, ledger, counts, planById, load, error],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLive(): Live {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLive outside LiveProvider");
  return v;
}
