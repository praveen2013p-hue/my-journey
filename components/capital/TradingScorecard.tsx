import type { ClosedLot } from "@/lib/fifo";
import type { Market } from "@/lib/db/schema-types";
import { formatMoney, formatPct } from "@/lib/format-money";
import { buildTradeScorecard } from "@/lib/trade-scorecard";

function EquityCurve({ points }: { points: { value: number }[] }) {
  if (points.length < 2) return null;
  const vals = [0, ...points.map((p) => p.value)];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const W = 320;
  const H = 90;
  const xy = vals.map((v, i) => [(i / (vals.length - 1)) * W, H - ((v - min) / span) * (H - 8) - 4] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const zeroY = H - ((0 - min) / span) * (H - 8) - 4;
  const up = vals[vals.length - 1] >= 0;
  const stroke = up ? "var(--color-pos)" : "var(--color-neg)";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" preserveAspectRatio="none" role="img" aria-label="Cumulative realized P&L">
      <defs>
        <linearGradient id="mj-eq-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" x2={W} y1={zeroY} y2={zeroY} stroke="var(--color-border)" strokeDasharray="3 4" />
      <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#mj-eq-fill)" className="mj-spark-area" />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: "pos" | "neg" | "gold"; hint?: string }) {
  const cls = tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : tone === "gold" ? "text-gold-light" : "";
  return (
    <div className="rounded-xl border border-border bg-panel-alt/60 px-3.5 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${cls}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

/** Journal-style scorecard (avg return in N days, payoff, profit factor, equity curve) from closed trades. */
export function TradingScorecard({ market, closedLots }: { market: Market; closedLots: ClosedLot[] }) {
  const s = buildTradeScorecard(closedLots);
  if (s.trades === 0) return null;
  const avgRet = s.avgReturnPct ?? 0;
  const avgDays = Math.round(s.avgHoldDays ?? 0);
  const payoff = s.avgWinPct != null && s.avgLossPct != null && s.avgLossPct !== 0 ? s.avgWinPct / Math.abs(s.avgLossPct) : null;
  const total = s.curve[s.curve.length - 1]?.value ?? 0;
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Trading scorecard">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Trading scorecard</h2>
          <p className="mt-1 text-sm text-muted">
            {s.trades} closed trade{s.trades === 1 ? "" : "s"} · booked{" "}
            <span className={total >= 0 ? "text-pos" : "text-neg"}>{formatMoney(market, total)}</span>
            {s.streak !== 0 && (
              <>
                {" "}· {Math.abs(s.streak)}-trade {s.streak > 0 ? "winning" : "losing"} streak
              </>
            )}
          </p>
        </div>
        <div
          className="rounded-xl border border-border bg-panel-alt/60 px-3.5 py-2.5 text-right"
          aria-label={`Average return ${formatPct(avgRet)} in ${avgDays} days`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Avg return</div>
          <div className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight">
            <span className={avgRet >= 0 ? "text-pos" : "text-neg"}>{formatPct(avgRet)}</span>
            <span className="text-sm font-normal text-muted"> in {avgDays} day{avgDays === 1 ? "" : "s"}</span>
          </div>
          <div className="text-[11px] text-muted">per trade · avg days held</div>
        </div>
      </div>
      <EquityCurve points={s.curve} />
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Avg win" value={formatPct(s.avgWinPct)} tone="pos" hint={s.avgHoldWinDays != null ? `held ${s.avgHoldWinDays.toFixed(0)}d` : undefined} />
        <Stat label="Avg loss" value={formatPct(s.avgLossPct)} tone="neg" hint={s.avgHoldLossDays != null ? `held ${s.avgHoldLossDays.toFixed(0)}d` : undefined} />
        <Stat label="Payoff" value={payoff != null ? `${payoff.toFixed(2)}×` : "—"} tone={payoff != null && payoff >= 1 ? "pos" : undefined} hint="avg win ÷ avg loss" />
        <Stat label="Profit factor" value={s.profitFactor != null ? s.profitFactor.toFixed(2) : "∞"} tone={s.profitFactor == null || s.profitFactor >= 1.5 ? "pos" : s.profitFactor < 1 ? "neg" : "gold"} hint="gross win ÷ gross loss" />
        <Stat label="Expectancy" value={s.expectancyAbs != null ? formatMoney(market, s.expectancyAbs) : "—"} tone={(s.expectancyAbs ?? 0) >= 0 ? "pos" : "neg"} hint="per trade" />
        <Stat
          label="Best trade"
          value={s.best ? s.best.symbol : "—"}
          tone="gold"
          hint={s.best ? `${formatMoney(market, s.best.pnlAbs)} · ${formatPct(s.best.pnlPct)}` : undefined}
        />
      </div>
    </section>
  );
}
