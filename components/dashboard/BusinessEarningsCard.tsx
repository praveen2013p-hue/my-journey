import { Chip } from "@/components/Chip";
import { CountUp } from "@/components/CountUp";
import type { BusinessEarnings } from "@/lib/business-earnings-data";
import type { Market } from "@/lib/db/schema-types";
import { formatMoney, formatPct } from "@/lib/format-money";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

function BusinessColumn({ market, label, earnings }: { market: Market; label: string; earnings: BusinessEarnings }) {
  return (
    <div className="flex-1">
      <h3 className="mb-1.5 text-sm font-semibold">{label}</h3>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <span className={`text-2xl font-semibold tabular-nums ${colorFor(earnings.totalPnl)}`}>
          <CountUp value={earnings.totalPnl} format={market} />
        </span>
        <Chip variant={earnings.xirrPct !== null ? (earnings.xirrPct >= 0 ? "green" : "red") : "neutral"}>
          {earnings.xirrPct !== null ? `${formatPct(earnings.xirrPct)} XIRR` : "XIRR —"}
        </Chip>
      </div>
      <p className="mt-2 text-xs text-muted">
        Present value {formatMoney(market, earnings.equity)} on {formatMoney(market, earnings.netContributions)}{" "}
        deposited
      </p>
    </div>
  );
}

/** Replaces the old Risk-on/Risk-off section (direct ask): how much each market business is making, annualized (XIRR) and in absolute terms. */
export function BusinessEarningsCard({ india, us }: { india: BusinessEarnings; us: BusinessEarnings }) {
  return (
    <section className="mj-card-hover rounded-xl border border-border bg-panel p-4.5" aria-label="Business earnings">
      <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Business earnings</h2>
      <div className="flex flex-col gap-5 lg:flex-row">
        <BusinessColumn market="IN" label="Earnings from Indian Business" earnings={india} />
        <BusinessColumn market="US" label="Earnings from US business" earnings={us} />
      </div>
    </section>
  );
}
