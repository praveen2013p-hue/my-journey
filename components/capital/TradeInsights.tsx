import type { ClosedLot } from "@/lib/fifo";
import type { Market } from "@/lib/db/schema-types";
import { formatMoney, formatPct } from "@/lib/format-money";
import { buildTradeInsights, MIN_SETUP_TRADES, type Tone } from "@/lib/trade-insights";

const DOT: Record<Tone, string> = { good: "🟢", warn: "🟡", bad: "🔴" };
const TONE_BORDER: Record<Tone, string> = {
  good: "border-pos/40 bg-pos/5",
  warn: "border-gold/40 bg-gold/5",
  bad: "border-neg/40 bg-neg/5",
};

function monthLabel(m: string) {
  const [y, mo] = m.split("-");
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(mo) - 1]} ${y.slice(2)}`;
}

function Mini({ label, value, tone, hint }: { label: string; value: string; tone?: Tone; hint?: string }) {
  const cls = tone === "good" ? "text-pos" : tone === "bad" ? "text-neg" : tone === "warn" ? "text-gold-light" : "";
  return (
    <div className="rounded-xl border border-border bg-panel-alt/60 px-3.5 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${cls}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

/** Automatic review of closed trades: plain-language takeaways, setups, risk, streaks and a monthly view. */
export function TradeInsights({
  market,
  closedLots,
  tagNames,
}: {
  market: Market;
  closedLots: ClosedLot[];
  tagNames: Record<string, string>;
}) {
  if (closedLots.length === 0) return null;
  const money = (n: number) => formatMoney(market, n);
  const i = buildTradeInsights(closedLots, tagNames, money);
  const maxAbs = Math.max(1, ...i.months.map((m) => Math.abs(m.pnl)));
  const r = i.risk;
  const riskTone: Tone = r.avgRiskPct == null || r.withStop < 3 ? "warn" : r.avgRiskPct <= 5 ? "good" : r.avgRiskPct <= 8 ? "warn" : "bad";

  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Trade journal insights">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Journal insights</h2>
      <p className="mt-1 text-sm text-muted">An automatic review of your {i.trades} closed trade{i.trades === 1 ? "" : "s"}.</p>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {i.takeaways.map((t, k) => (
          <li key={k} className={`flex gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${TONE_BORDER[t.tone]}`}>
            <span aria-hidden>{DOT[t.tone]}</span>
            <span>{t.text}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Mini label="Longest win streak" value={`${i.longestWin}`} tone={i.longestWin >= 3 ? "good" : "warn"} hint="trades in a row" />
        <Mini label="Longest loss streak" value={`${i.longestLoss}`} tone={i.longestLoss >= 4 ? "bad" : i.longestLoss >= 3 ? "warn" : "good"} hint="trades in a row" />
        <Mini
          label="Avg risk per trade"
          value={r.avgRiskPct != null ? `${r.avgRiskPct.toFixed(1)}%` : "—"}
          tone={riskTone}
          hint={r.withStop ? `buy to stop, ${r.withStop} trade${r.withStop === 1 ? "" : "s"} with a stop` : "no stops saved yet"}
        />
        <Mini
          label="Avg R multiple"
          value={r.avgR != null ? `${r.avgR.toFixed(2)}R` : "—"}
          tone={r.avgR == null ? undefined : r.avgR >= 1 ? "good" : r.avgR >= 0 ? "warn" : "bad"}
          hint="profit ÷ risk taken"
        />
      </div>

      <h3 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Setups</h3>
      <div className="mt-2 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-0 text-sm">
          <thead className="bg-panel-alt/60 text-left text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-3 py-2">Setup</th>
              <th className="hidden px-3 py-2 text-right sm:table-cell">Trades</th>
              <th className="px-2 py-2 text-right sm:px-3">Avg return</th>
              <th className="hidden px-3 py-2 text-right sm:table-cell">Avg days</th>
              <th className="px-3 py-2 text-right">Total P&amp;L</th>
            </tr>
          </thead>
          <tbody>
            {i.setups.map((s) => {
              const few = s.trades < MIN_SETUP_TRADES;
              const tone: Tone = few ? "warn" : s.avgReturnPct > 0 ? "good" : "bad";
              return (
                <tr key={s.name} className="border-t border-border">
                  <td className="px-3 py-2">
                    <span aria-hidden>{DOT[tone]}</span> {s.name}
                    <span className="ml-1.5 text-[11px] text-muted"><span className="sm:hidden">{s.trades} trade{s.trades === 1 ? "" : "s"}</span>{few && <span className="hidden sm:inline">(few trades)</span>}</span>
                  </td>
                  <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">{s.trades}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${s.avgReturnPct >= 0 ? "text-pos" : "text-neg"}`}>{formatPct(s.avgReturnPct)}</td>
                  <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">{Math.round(s.avgDays)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${s.totalPnl >= 0 ? "text-pos" : "text-neg"}`}>{money(s.totalPnl)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[11px] text-muted">🟢 making money · 🟡 too few trades to judge · 🔴 losing money. Tag a setup when you log a buy to see it here.</p>

      {i.months.length > 0 && (
        <>
          <h3 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Month by month (booked P&amp;L)</h3>
          <div className="mt-3 flex h-36 items-stretch gap-1.5 sm:gap-2" role="img" aria-label="Booked profit and loss by month">
            {i.months.map((m) => {
              const h = Math.max(4, (Math.abs(m.pnl) / maxAbs) * 100);
              const up = m.pnl >= 0;
              return (
                <div key={m.month} className="flex min-w-0 flex-1 flex-col" title={`${monthLabel(m.month)}: ${money(m.pnl)} · ${m.trades} trade${m.trades === 1 ? "" : "s"}`}>
                  <div className="flex flex-1 items-end">
                    <div className={`w-full rounded-t-md ${up ? "bg-pos" : "hidden"}`} style={{ height: up ? `${h}%` : 0, opacity: 0.85 }} />
                  </div>
                  <div className="h-px bg-border" />
                  <div className="flex flex-1 items-start">
                    <div className={`w-full rounded-b-md ${up ? "hidden" : "bg-neg"}`} style={{ height: up ? 0 : `${h}%`, opacity: 0.85 }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-1.5 sm:gap-2">
            {i.months.map((m) => (
              <div key={m.month} className="min-w-0 flex-1 truncate text-center text-[10px] text-muted">{monthLabel(m.month).split(" ")[0]}</div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
