import Link from "next/link";
import { ChartButton } from "@/components/TradingViewLink";
import type { TvInboxItem } from "@/lib/tv-inbox";

function istTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

/** Dashboard: the latest hand-set TradingView alerts (full list on /tv-alerts). */
export function TvAlertsCard({ items }: { items: TvInboxItem[] }) {
  return (
    <section className="mj-card-hover rounded-xl border border-border bg-panel p-4.5" aria-label="Latest TradingView alerts">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Latest TradingView alerts</h2>
        <Link href="/tv-alerts" prefetch={false} className="text-xs font-semibold text-gold-light hover:underline">
          See all →
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">
          None yet. <Link href="/tv-alerts" className="text-gold-light hover:underline">Set one up</Link> and it lands here the moment it fires.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-row-border">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2">
              <div className="w-24 shrink-0">
                <div className="font-semibold">{i.ticker ?? "Message"}</div>
                <div className="text-[11px] text-muted">{i.exchange ?? ""}</div>
              </div>
              <div className="min-w-0 flex-1 truncate text-sm text-muted">{i.text ?? i.alertName ?? ""}</div>
              <div className="shrink-0 text-right text-xs tabular-nums text-muted">{istTime(i.receivedAt)}</div>
              {i.ticker && <ChartButton exchange={i.exchange ?? "NSE"} ticker={i.ticker} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
