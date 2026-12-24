import { motion } from "motion/react";
import { ArrowRight, Plus } from "lucide-react";
import { Count, Countdown, Mark, Skeleton, Tube } from "../components/kit";
import { SideSwitch } from "../components/AppShell";
import { Account, Activity, EmptyNote, Head, Panel, PaymentsChart, PlanChip, TabRow, Tile, Tiles, ease, fmt, leftOn, useBook, useMyTabs, xlm } from "../components/app";
import { useTx } from "../components/tx";
import { tab, type Plan, type Subscription } from "../lib/chain";
import { amount, date } from "../lib/format";
import { useNow } from "../lib/hooks";
import { href } from "../lib/router";
import { useWallet } from "../lib/wallet";

type Row = { sub: Subscription; plan: Plan };

// ── Page ─────────────────────────────────────────────────────────────────────

export function Dashboard() {
  const w = useWallet();
  const merchant = w.side === "sell";

  return (
    <div>
      <SideSwitch route="home" className="mb-6 sm:hidden" />
      {/* Fade in when the account changes. */}
      <motion.div
        key={w.side + (w.address ?? "")}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease }}
      >
        {!w.address ? (
          <Skeleton className="h-[480px] rounded-[30px]" />
        ) : merchant ? (
          <MerchantView me={w.address} />
        ) : (
          <SubscriberView me={w.address} />
        )}
      </motion.div>
    </div>
  );
}

// ── Subscriber ───────────────────────────────────────────────────────────────

function SubscriberView({ me }: { me: string }) {
  const now = useNow();
  const { loaded, rows, active, spent, exposure, next, events } = useMyTabs(me);
  const data = loaded ? rows : null;

  return (
    <div className="space-y-5">
      <Head
        title="Your subscriptions"
        actions={
          <a href={href("plans")} className="btn-ink h-11 px-5">
            Browse plans <ArrowRight className="size-4" />
          </a>
        }
      />
      <div data-tour="dash">
        <Tiles>
        <Tile label="Active tabs" hint="subscriptions running">
          {data ? <Count value={active.length} /> : "…"}
        </Tile>
        <Tile label="Paid so far" hint="XLM, all tabs">
          {data ? <Count value={xlm(spent)} format={fmt} /> : "…"}
        </Tile>
        <Tile label="Most still payable" hint="what's left on every cap" accent>
          {data ? <Count value={xlm(exposure)} format={fmt} /> : "…"}
        </Tile>
        <Tile
          label="Next charge"
          hint={next ? date(next) : "nothing scheduled"}
        >
          {next ? <Countdown to={next} /> : "—"}
        </Tile>
      </Tiles>
        </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <PaymentsChart events={events} title="Your payments" />
          <Panel
            title="Your tabs"
            action={
              <a
                href={href("plans")}
                className="flex items-center gap-1 text-[13px] text-ink-2 transition hover:text-ink"
              >
                Browse plans <ArrowRight className="size-3.5" />
              </a>
            }
          >
            {!data ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[76px] rounded-[20px]" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <EmptyNote
                title="No tabs yet"
                action={
                  <a href={href("plans")} className="btn-ink h-11 px-5">
                    Find a plan <ArrowRight className="size-4" />
                  </a>
                }
              >
                Subscribe to a plan and it shows up here, with its cap and its
                next charge.
              </EmptyNote>
            ) : (
              <ul className="space-y-2">
                {rows.map((r) => (
                  <TabRow
                    key={r.sub.id.toString()}
                    row={r}
                    now={now}
                    needsRenew={r.allowance < leftOn(r)}
                  />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Account />
          <Activity events={events} />
        </div>
      </div>
    </div>
  );
}

// ── Merchant ─────────────────────────────────────────────────────────────────

function MerchantView({ me }: { me: string }) {
  const w = useWallet();
  const run = useTx();
  const { ready, plans, rows, due, active, collected, upcoming, events, isDue } = useBook(me);

  const collect = (r: Row) =>
    run(
      `Collect tab #${r.sub.id} · ${amount(r.plan.amount, r.plan.token)}`,
      (s) => tab.collect(s, r.sub.id),
    );

  return (
    <div className="space-y-5">
      <Head
        title="Your business"
        actions={
          <>
            <a href={href("merchant")} className="btn-line h-11 px-5">
              <Plus className="size-4" /> New plan
            </a>
            <button
              className="btn-ink h-11 px-5"
              disabled={!due.length || !w.signer}
              onClick={async () => {
                for (const r of due) await collect(r);
              }}
            >
              Collect {due.length || ""} due
            </button>
          </>
        }
      />
      <div data-tour="dash">
        <Tiles>
        <Tile label="Plans">
          {ready ? <Count value={plans.length} /> : "…"}
        </Tile>
        <Tile label="Active subscribers">
          {ready ? <Count value={active.length} /> : "…"}
        </Tile>
        <Tile
          label="Due now"
          hint={due.length ? "ready to collect" : "nothing waiting"}
          accent={due.length > 0}
        >
          {ready ? <Count value={due.length} /> : "…"}
        </Tile>
        <Tile label="Collected" hint="XLM, all time">
          {ready ? <Count value={xlm(collected)} format={fmt} /> : "…"}
        </Tile>
      </Tiles>
        </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <PaymentsChart events={events} title="Revenue" />
          <Panel
            title="Collections"
            action={
              <a
                href={href("merchant")}
                className="flex items-center gap-1 text-[13px] text-ink-2 transition hover:text-ink"
              >
                All subscribers <ArrowRight className="size-3.5" />
              </a>
            }
          >
            {!ready ? (
              <Skeleton className="h-40 rounded-[20px]" />
            ) : rows.length === 0 ? (
              <EmptyNote title="No subscribers yet">
                Share a plan's checkout link. When someone subscribes, their
                payments show up here.
              </EmptyNote>
            ) : (
              <ul className="space-y-2">
                {[...due, ...upcoming].slice(0, 8).map((r) => {
                  const d = isDue(r);
                  return (
                    <li
                      key={r.sub.id.toString()}
                      className="flex items-center gap-3 rounded-[18px] bg-black/20 px-4 py-3 ring-1 ring-white/[0.06]"
                    >
                      <Mark seed={r.sub.subscriber} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                          <span className="truncate">{r.plan.name}</span>
                          <span className="num shrink-0 text-[12px] text-ink-2">
                            {r.sub.periods_paid}/{r.sub.max_periods}
                          </span>
                        </div>
                        <Tube
                          paid={r.sub.periods_paid}
                          max={r.sub.max_periods}
                          className="mt-2 h-2.5"
                        />
                      </div>
                      <div className="w-[104px] shrink-0 text-right">
                        {d ? (
                          <button
                            className="btn-ink h-8 w-full px-3 text-[12px]"
                            disabled={!w.signer}
                            onClick={() => void collect(r)}
                          >
                            Collect {amount(r.plan.amount, r.plan.token)}
                          </button>
                        ) : (
                          <span className="text-[12px] text-mute">
                            in{" "}
                            <Countdown
                              to={Number(r.sub.next_due)}
                              className="text-ink-2"
                            />
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel
            title="Your plans"
            action={
              <a
                href={href("merchant")}
                className="flex items-center gap-1 text-[13px] text-ink-2 transition hover:text-ink"
              >
                <Plus className="size-3.5" /> New plan
              </a>
            }
          >
            {plans.length === 0 ? (
              <EmptyNote
                title="No plans yet"
                action={
                  <a href={href("merchant")} className="btn-ink h-11 px-5">
                    Publish a plan <ArrowRight className="size-4" />
                  </a>
                }
              >
                A plan is an amount and a period. A one-minute period lets you
                watch charges arrive live.
              </EmptyNote>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {plans.map((p) => (
                  <PlanChip key={p.id.toString()} plan={p} />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Account />
          <Activity events={events} />
        </div>
      </div>
    </div>
  );
}



