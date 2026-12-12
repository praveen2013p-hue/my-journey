import { Chip, type ChipVariant } from "@/components/Chip";
import { CountUp } from "@/components/CountUp";
import type { ZerodhaInvestmentRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import type { CombinedYearRow, YearStatus, ZerodhaProjection } from "@/lib/zerodha-plan";
import { InvestmentModal } from "./InvestmentModal";

const STATUS: Record<YearStatus, { label: string; variant: ChipVariant }> = {
  ahead: { label: "On target", variant: "green" },
  near: { label: "Near target", variant: "amber" },
  behind: { label: "Below target", variant: "red" },
  planned: { label: "Planned", variant: "neutral" },
};

type Cur = "IN" | "US";
const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
const th = "whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted";
const td = "whitespace-nowrap px-3 py-2.5 text-right tabular-nums";

function Tile({ label, value, tone, hint, hero, cur }: { label: string; value: number; tone?: "pos" | "neg" | "gold"; hint?: string; hero?: boolean; cur: Cur }) {
  const money = (n: number) => formatMoney(cur, n);
  const color = tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : tone === "gold" ? "text-gold-light" : "";
  return (
    <div className={`min-w-0 rounded-xl border border-border bg-panel p-4 shadow-md ${hero ? "mj-page-hero" : ""}`}>
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 truncate font-semibold tabular-nums ${hero ? "text-[28px] leading-tight" : "text-xl"} ${color}`} title={money(value)}>
        <CountUp value={value} format={cur} />
      </div>
      {hint && <div className="mt-0.5 truncate text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function ZerodhaSummary({
  invested,
  finalValue,
  finalYear,
  thisYearEarning,
  thisYear,
  retained,
  withdrawn,
  count,
  cur,
}: {
  cur: Cur;
  invested: number;
  finalValue: number;
  finalYear: number;
  thisYearEarning: number;
  thisYear: number;
  retained: number;
  withdrawn: number;
  count: number;
}) {
  const growth = invested > 0 ? ((finalValue - invested) / invested) * 100 : 0;
  return (
    <section aria-label="Zerodha summary" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <div className="col-span-2 lg:col-span-1">
        <Tile cur={cur} label={`Value by ${finalYear}`} value={finalValue} hero hint={`${growth >= 0 ? "+" : ""}${growth.toFixed(0)}% on what you put in`} />
      </div>
      <Tile cur={cur} label="Total put in" value={invested} hint={`${count} amount${count === 1 ? "" : "s"}`} />
      <Tile cur={cur} label={`Target earning ${thisYear}`} value={thisYearEarning} tone={thisYearEarning >= 0 ? "pos" : "neg"} hint="All amounts, this year" />
      <Tile cur={cur} label="Kept invested" value={retained} tone="pos" hint="Retain % of original, each year" />
      <Tile cur={cur} label="Taken out" value={withdrawn} tone="gold" hint="Earnings you withdraw" />
    </section>
  );
}

export function CombinedTable({ rows, thisYear, cur }: { rows: CombinedYearRow[]; thisYear: number; cur: Cur }) {
  const money = (n: number) => formatMoney(cur, n);
  const totals = rows.reduce((s, r) => ({ earning: s.earning + r.earning, retained: s.retained + r.retained, withdrawn: s.withdrawn + r.withdrawn }), { earning: 0, retained: 0, withdrawn: 0 });
  return (
    <section className="rounded-xl border border-border bg-panel shadow-md" aria-label="All amounts year by year">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">All amounts, year by year</h2>
        <span className="text-xs text-muted">Finished plans are held at their final value</span>
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${th} text-left`}>Year</th>
              <th scope="col" className={`${th} text-right`}>Opening</th>
              <th scope="col" className={`${th} text-right`}>Earning</th>
              <th scope="col" className={`${th} text-right`}>Kept invested</th>
              <th scope="col" className={`${th} text-right`}>Taken out</th>
              <th scope="col" className={`${th} text-right`}>Closing</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.year} className={`border-b border-border/50 ${r.year === thisYear ? "bg-gold-wash" : ""}`}>
                <td className="px-3 py-2.5 text-left font-medium">
                  {r.year}
                  {r.year === thisYear && <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-gold-light">Now</span>}
                </td>
                <td className={td}>{money(r.opening)}</td>
                <td className={`${td} ${r.earning > 0 ? "text-pos" : r.earning < 0 ? "text-neg" : "text-muted"}`}>{money(r.earning)}</td>
                <td className={`${td} text-pos`}>{money(r.retained)}</td>
                <td className={`${td} text-gold-light`}>{money(r.withdrawn)}</td>
                <td className={`${td} font-semibold`}>{money(r.closing)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="px-3 py-3 text-left">Total</td>
              <td className={td} />
              <td className={`${td} ${totals.earning >= 0 ? "text-pos" : "text-neg"}`}>{money(totals.earning)}</td>
              <td className={`${td} text-pos`}>{money(totals.retained)}</td>
              <td className={`${td} text-gold-light`}>{money(totals.withdrawn)}</td>
              <td className={td}>{rows.length ? money(rows[rows.length - 1].closing) : "—"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

/** `investment` is the saved row (what Edit changes); `shown` is the same amount in the currency on screen. */
export function InvestmentCard({
  investment,
  shown,
  projection,
  thisYear,
  cur,
}: {
  investment: ZerodhaInvestmentRow;
  shown: ZerodhaInvestmentRow;
  projection: ZerodhaProjection;
  thisYear: number;
  cur: Cur;
}) {
  const money = (n: number) => formatMoney(cur, n);
  const last = projection.rows.at(-1);
  const logged = projection.rows.filter((r) => r.actualEarning !== null);
  const onTrack = logged.filter((r) => r.status === "ahead").length;
  const targetVaries = projection.rows.some((r) => r.targetPct !== projection.rows[0].targetPct);
  const retainVaries = projection.rows.some((r) => r.retainPct !== projection.rows[0].retainPct);
  return (
    <section className="rounded-xl border border-border bg-panel shadow-md" aria-label={investment.name}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h3 className="truncate font-serif text-xl font-semibold">{investment.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="tabular-nums">{money(shown.amount)} from {investment.start_year}</span>
            {targetVaries ? (
              <Chip variant="gold">Target varies by year ({pct(Math.min(...projection.rows.map((r) => r.targetPct)))}–{pct(Math.max(...projection.rows.map((r) => r.targetPct)))})</Chip>
            ) : (
              <Chip variant="gold">{pct(investment.target_pct)} target a year</Chip>
            )}
            {retainVaries ? (
              <Chip variant="green">Retain varies by year ({pct(Math.min(...projection.rows.map((r) => r.retainPct)))}–{pct(Math.max(...projection.rows.map((r) => r.retainPct)))} of original)</Chip>
            ) : (
              <Chip variant="green">Keep {pct(investment.retain_pct)} of original = {money((shown.amount * investment.retain_pct) / 100)} a year</Chip>
            )}
            {logged.length > 0 && (
              <Chip variant={onTrack === logged.length ? "green" : onTrack >= logged.length / 2 ? "amber" : "red"}>
                {onTrack}/{logged.length} years on target
              </Chip>
            )}
          </div>
          {investment.notes && <p className="mt-1.5 text-xs text-muted">{investment.notes}</p>}
        </div>
        <div className="flex items-center gap-3">
          {last && (
            <div className="text-right">
              <div className="text-xs text-muted">By {last.year}</div>
              <div className="text-lg font-semibold tabular-nums">{money(projection.finalValue)}</div>
            </div>
          )}
          <InvestmentModal investment={investment} trigger="edit" />
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${th} text-left`}>Year</th>
              <th scope="col" className={`${th} text-right`}>Opening</th>
              <th scope="col" className={`${th} text-right`}>Target</th>
              <th scope="col" className={`${th} text-right`}>Target earning</th>
              <th scope="col" className={`${th} text-right`}>Actual</th>
              <th scope="col" className={`${th} text-right`} title="Retain % of the original amount">Retain % of original</th>
              <th scope="col" className={`${th} text-right`}>Kept invested</th>
              <th scope="col" className={`${th} text-right`}>Taken out</th>
              <th scope="col" className={`${th} text-right`}>Closing</th>
              <th scope="col" className={`${th} text-center`}>vs target</th>
            </tr>
          </thead>
          <tbody>
            {projection.rows.map((r) => (
              <tr key={r.year} className={`border-b border-border/50 ${r.year === thisYear ? "bg-gold-wash" : ""}`}>
                <td className="px-3 py-2.5 text-left font-medium">{r.year}</td>
                <td className={td}>{money(r.opening)}</td>
                <td className={`${td} ${r.targetPct !== investment.target_pct ? "text-gold-light" : "text-muted"}`}>{pct(r.targetPct)}</td>
                <td className={td}>{money(r.targetEarning)}</td>
                <td className={`${td} ${r.actualEarning === null ? "text-muted" : r.actualEarning >= 0 ? "text-pos" : "text-neg"}`}>
                  {r.actualEarning === null ? "—" : money(r.actualEarning)}
                </td>
                <td className={`${td} ${r.retainPct !== investment.retain_pct ? "text-gold-light" : "text-muted"}`}>{pct(r.retainPct)}</td>
                <td className={`${td} ${r.retained >= 0 ? "text-pos" : "text-neg"}`}>{money(r.retained)}</td>
                <td className={`${td} text-gold-light`}>{money(r.withdrawn)}</td>
                <td className={`${td} font-semibold`}>{money(r.closing)}</td>
                <td className="px-3 py-2.5 text-center">
                  <Chip variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Chip>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="px-3 py-3 text-left">Total</td>
              <td className={td} colSpan={3} />
              <td className={`${td} ${projection.totalEarning >= 0 ? "text-pos" : "text-neg"}`} title="Earning used in the plan (actual where logged)">{money(projection.totalEarning)}</td>
              <td className={td} />
              <td className={`${td} text-pos`}>{money(projection.totalRetained)}</td>
              <td className={`${td} text-gold-light`}>{money(projection.totalWithdrawn)}</td>
              <td className={td}>{money(projection.finalValue)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="px-5 py-3 text-[11px] text-muted">
        Retain % is of the original amount, capped at what the year earned; the rest is taken out. Gold % = changed for that year. Status: 🟢 actual at or above target · 🟡 within 80% · 🔴 below 80% · grey = not logged yet.
      </p>
    </section>
  );
}
