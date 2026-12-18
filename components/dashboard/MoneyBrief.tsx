import Link from "next/link";
import type { ReactNode } from "react";
import type { BusinessEarnings } from "@/lib/business-earnings-data";
import { briefMoney, type BriefAttention, type NetWorthDelta } from "@/lib/money-brief";
import { formatPct } from "@/lib/format-money";
import { compactInr } from "@/lib/format-compact-inr";
import type { TvInboxItem } from "@/lib/tv-inbox";

function tone(v: number | null): string {
  return v === null || v === 0 ? "text-text" : v > 0 ? "text-pos" : "text-neg";
}

function Arrow({ v }: { v: number }) {
  return <span aria-hidden="true">{v >= 0 ? "▲" : "▼"} </span>;
}

function Panel({ title, href, children, foot }: { title: string; href: string; children: ReactNode; foot: string }) {
  return (
    <div className="mj-brief-panel flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-panel-alt/60 p-4">
      <Link href={href} prefetch={false} className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted hover:text-gold-light">
        {title}
      </Link>
      <div className="flex flex-1 flex-col gap-2">{children}</div>
      <Link href={href} prefetch={false} className="text-xs text-muted hover:text-gold-light">
        {foot} →
      </Link>
    </div>
  );
}

function TradeLine({ market, e }: { market: "IN" | "US"; e: BusinessEarnings }) {
  if (e.openCount === 0) {
    return (
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted">{market === "IN" ? "India" : "US"}</span>
        <span className="text-xs text-muted">No open trades</span>
      </div>
    );
  }
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-sm text-muted">
        {market === "IN" ? "India" : "US"} <span className="text-xs">· {e.openCount} open</span>
      </span>
      <span className="text-right">
        {e.openPnl !== null ? (
          <span className={`font-serif text-xl font-semibold tabular-nums ${tone(e.openPnl)}`}>
            <Arrow v={e.openPnl} />
            {briefMoney(market, e.openPnl)}
            {e.openPnlPct !== null && <span className="ml-1.5 text-xs font-medium">{formatPct(e.openPnlPct)}</span>}
          </span>
        ) : (
          <span className="text-xs text-muted">Price not available</span>
        )}
        {e.dayChange !== null && (
          <span className={`block text-xs tabular-nums ${tone(e.dayChange)}`}>
            Today {e.dayChange >= 0 ? "+" : ""}
            {briefMoney(market, e.dayChange)}
          </span>
        )}
      </span>
    </div>
  );
}

const ATTENTION_DOT: Record<BriefAttention["tone"], string> = { red: "bg-neg", amber: "bg-warn", neutral: "bg-border-strong" };

/**
 * Top of the Dashboard: one card answering "what do I need to know today?".
 * Net worth change, live P&L on open trades, fresh TradingView alerts and
 * what needs attention. Every figure is already loaded by the page; amounts
 * carry their currency symbol so Privacy mode masks them and % stays.
 */
export function MoneyBrief({
  netWorth,
  deltas,
  india,
  us,
  newAlerts,
  alertCount,
  attention,
}: {
  netWorth: number | null;
  deltas: NetWorthDelta[];
  india: BusinessEarnings;
  us: BusinessEarnings;
  newAlerts: TvInboxItem[];
  alertCount: number;
  attention: BriefAttention[];
}) {
  return (
    <section aria-label="Daily money brief" className="mj-brief-card rounded-2xl border border-gold-border bg-panel p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">Today&apos;s money brief</h2>
        <span className="text-xs text-muted">Net worth, trades, alerts and dues in one look</span>
      </div>
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
        <Panel title="Net worth" href="/net-worth" foot="Open Net Worth">
          {netWorth !== null ? (
            <>
              <span className="font-serif text-2xl font-semibold tabular-nums">{compactInr(netWorth)}</span>
              {deltas.length === 0 ? (
                <span className="text-xs text-muted">Add another month to see the change.</span>
              ) : (
                deltas.map((d) => (
                  <span key={d.label} className={`text-sm tabular-nums ${tone(d.abs)}`}>
                    <Arrow v={d.abs} />
                    {compactInr(Math.abs(d.abs))}
                    {d.pct !== null && <span className="ml-1 text-xs">({formatPct(d.pct)})</span>}
                    <span className="ml-1.5 text-xs text-muted">{d.label}</span>
                  </span>
                ))
              )}
            </>
          ) : (
            <span className="text-sm text-muted">Add a month in Mutual Funds or NPS to start.</span>
          )}
        </Panel>

        <Panel title="Open trades, live" href="/in-market-business" foot="Open trade logs">
          <TradeLine market="IN" e={india} />
          <TradeLine market="US" e={us} />
          <span className="text-[11px] text-muted">Before charges. Yahoo prices, India ~15 min late.</span>
        </Panel>

        <Panel title="TradingView, last 24h" href="/tv-alerts" foot="See all alerts">
          {newAlerts.length === 0 ? (
            <span className="text-sm text-muted">No new alerts today.</span>
          ) : (
            <>
              <span className="font-serif text-2xl font-semibold tabular-nums">
                {alertCount}
                <span className="ml-1.5 text-sm font-normal text-muted">new</span>
              </span>
              <ul className="flex flex-col gap-1 text-sm">
                {newAlerts.slice(0, 3).map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">{a.ticker ?? "Message"}</span>
                    <span className="min-w-0 flex-1 truncate text-right text-xs text-muted">{a.text ?? a.alertName ?? ""}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="Needs attention" href={attention[0]?.href ?? "/vault"} foot={attention.length > 0 ? "Open it" : "Open Family Vault"}>
          {attention.length === 0 ? (
            <span className="text-sm text-pos">✓ All clear for the next 7 days.</span>
          ) : (
            <ul className="flex flex-col gap-2">
              {attention.map((a) => (
                <li key={a.id}>
                  <Link href={a.href} prefetch={false} className="flex items-start gap-2 text-sm hover:text-gold-light">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ATTENTION_DOT[a.tone]}`} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.text}</span>
                      <span className="block truncate text-xs text-muted">{a.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </section>
  );
}
