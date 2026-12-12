import { Chip, type ChipVariant } from "@/components/Chip";
import { CountUp } from "@/components/CountUp";
import { WealthGrowthChartLazy } from "@/components/mutual-funds/WealthGrowthChartLazy";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import { PF_COLORS } from "./colors";
import { fyLabel, pfNetWorth, type PfLedger, type PfMonthRow, type PfYearRow, type RateSource } from "@/lib/provident-fund";


const money = (n: number) => formatMoney("IN", n);
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthShort = (m: string) => `${SHORT[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

export function rateChip(rate: number, source: RateSource): { variant: ChipVariant; text: string } {
  const variant: ChipVariant = rate >= 8.25 ? "green" : rate >= 8 ? "amber" : "red";
  return { variant, text: `${rate}%${source === "expected" ? " expected" : source === "yours" ? " (yours)" : ""}` };
}

function Stat({ label, value, color, hint }: { label: string; value: number; color?: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />}
        {label}
      </div>
      <div className="mt-0.5 truncate text-lg font-semibold tabular-nums" title={money(value)}>
        {money(value)}
      </div>
      {hint && <div className="truncate text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

/** The hero: balance today, what it's made of, and how it grew. */
export function PfOverview({ ledger, currentFy }: { ledger: PfLedger; currentFy: number }) {
  const t = ledger.totals;
  const thisYear = ledger.years.find((y) => y.fyStart === currentFy) ?? ledger.years[ledger.years.length - 1];
  const rc = rateChip(thisYear.rate, thisYear.rateSource);
  const parts = [
    { label: "Your contributions", value: t.employee, color: PF_COLORS.employee },
    { label: "Company contributions", value: t.employer, color: PF_COLORS.employer },
    { label: "Opening balance", value: t.broughtIn, color: PF_COLORS.opening },
    { label: "Interest earned", value: t.interest, color: PF_COLORS.interest },
  ].filter((p) => p.value > 0);
  const gross = parts.reduce((s, p) => s + p.value, 0);
  const interestShare = gross > 0 ? (t.interest / gross) * 100 : 0;

  const chartPoints = pfNetWorth(ledger).rows.map((r) => ({
    time: r.entry.month,
    invested: Math.round(r.cumulativeInvested),
    value: r.entry.current_value,
  }));

  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Provident Fund overview">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">PF balance today</div>
            <div className="mt-2 truncate text-[40px] font-semibold leading-none tabular-nums sm:text-[44px]" title={money(t.value)}>
              <CountUp value={t.value} format="IN" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Chip variant={rc.variant}>
                {fyLabel(thisYear.fyStart)} · {rc.text}
              </Chip>
              {t.interestFySoFar > 0 && <Chip variant="green">+{money(t.interestFySoFar)} interest this year so far</Chip>}
            </div>
            <p className="mt-2 text-xs text-muted">
              Includes interest earned this year that EPFO adds to your passbook at the end of March.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-border pt-4">
            <Stat label="Your share" value={t.employeeShare} color={PF_COLORS.employee} hint={`${money(t.employee)} put in`} />
            <Stat label="Company share" value={t.employerShare} color={PF_COLORS.employer} hint={`${money(t.employer)} put in`} />
            <Stat label="Interest earned" value={t.interest} color={PF_COLORS.interest} hint={`${interestShare.toFixed(0)}% of everything that went in`} />
            <Stat label="Withdrawn" value={t.withdrawn} color={t.withdrawn > 0 ? PF_COLORS.withdrawn : undefined} hint={t.withdrawn > 0 ? "Interest stopped on it from that month" : "Nothing taken out"} />
          </div>

          {gross > 0 && (
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Where it came from</div>
              <div className="flex h-3.5 overflow-hidden rounded-full bg-panel-alt">
                {parts.map((p) => (
                  <span key={p.label} className="mj-mix-seg h-full" style={{ width: `${(p.value / gross) * 100}%`, background: p.color }} title={`${p.label}: ${compactInr(p.value)}`} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                {parts.map((p) => (
                  <span key={p.label} className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
                    {p.label} {((p.value / gross) * 100).toFixed(0)}%
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Balance growth</h3>
          <WealthGrowthChartLazy points={chartPoints} labels={{ value: "PF balance (with interest)", invested: "Money put in, less withdrawals" }} />
        </div>
      </div>
    </section>
  );
}

/** Interest month by month for the last two financial years, March marked where it's added to the balance. */
export function InterestByMonth({ months }: { months: PfMonthRow[] }) {
  const lastFy = months[months.length - 1]?.fyStart;
  const shown = months.filter((m) => m.fyStart >= lastFy - 1);
  if (shown.length === 0) return null;
  const max = Math.max(...shown.map((m) => m.interest), 1);
  const best = shown.reduce((a, b) => (b.interest > a.interest ? b : a));
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Interest month by month">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Interest, month by month</h2>
        <span className="text-xs text-muted">Highest {money(best.interest)} in {monthShort(best.month)}</span>
      </div>
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label="Monthly interest bars">
        {shown.map((m) => (
          <div key={m.month} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
            <div
              className="mj-bar-grow w-full rounded-t-[3px]"
              style={{
                height: `${Math.max(2, (m.interest / max) * 100)}%`,
                background: m.withdrawal > 0 ? PF_COLORS.withdrawn : m.month.endsWith("-03-01") ? "#c9a24a" : PF_COLORS.interest,
                opacity: m.fyStart === lastFy ? 1 : 0.55,
              }}
              title={`${monthShort(m.month)}: ${money(m.interest)} interest${m.credited > 0 ? ` · ${money(m.credited)} added to balance` : ""}${m.withdrawal > 0 ? ` · ${money(m.withdrawal)} withdrawn` : ""}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px] overflow-visible whitespace-nowrap text-[11px] text-muted">
        {shown.map((m) => (
          <span key={m.month} className="min-w-0 flex-1 overflow-visible text-left">
            {m.month.endsWith("-04-01") ? `Apr ${m.month.slice(2, 4)}` : m.month.endsWith("-10-01") ? `Oct ${m.month.slice(2, 4)}` : ""}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: PF_COLORS.interest }} /> Interest that month</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#c9a24a]" /> March: year&apos;s interest added</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: PF_COLORS.withdrawn }} /> Withdrawal month</span>
        <span>Faded = previous year</span>
      </div>
    </section>
  );
}

/** One stacked bar per financial year: carried over, your money, company money, interest. */
export function YearBars({ years }: { years: PfYearRow[] }) {
  const shown = years.slice(-10);
  if (shown.length === 0) return null;
  const max = Math.max(...shown.map((y) => y.closing), 1);
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="How your PF grew each year">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Year by year</h2>
        <span className="text-xs text-muted">Balance at the end of each year</span>
      </div>
      <div className="flex h-44 items-end gap-2 sm:gap-3">
        {shown.map((y) => {
          const added = y.employee + y.employer + y.interest;
          const carried = Math.max(0, y.closing - added);
          const scale = added + carried > 0 ? y.closing / (added + carried) : 0;
          const segs = [
            { v: carried * scale, c: PF_COLORS.opening, l: "Carried over / opening balance" },
            { v: y.employee * scale, c: PF_COLORS.employee, l: "You put in" },
            { v: y.employer * scale, c: PF_COLORS.employer, l: "Company put in" },
            { v: y.interest * scale, c: PF_COLORS.interest, l: "Interest" },
          ];
          return (
            <div key={y.fyStart} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              <span className="mb-1 truncate text-[11px] font-semibold tabular-nums text-text">{compactInr(y.closing)}</span>
              <div className="mj-bar-grow flex w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-t-md" style={{ height: `${(y.closing / max) * 100}%` }}>
                {segs.map((s) => (
                  <span key={s.l} style={{ height: y.closing > 0 ? `${(s.v / y.closing) * 100}%` : 0, background: s.c, opacity: s.c === PF_COLORS.opening ? 0.45 : 1 }} title={`${y.label} · ${s.l}: ${compactInr(s.v)}`} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-2 text-[11px] text-muted sm:gap-3">
        {shown.map((y) => (
          <span key={y.fyStart} className="min-w-0 flex-1 truncate text-center">
            {String(y.fyStart).slice(2)}-{String((y.fyStart + 1) % 100).padStart(2, "0")}
            {y.running ? "*" : ""}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm opacity-50" style={{ background: PF_COLORS.opening }} /> Carried over</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: PF_COLORS.employee }} /> You</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: PF_COLORS.employer }} /> Company</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: PF_COLORS.interest }} /> Interest</span>
        <span>* year still running</span>
      </div>
    </section>
  );
}

const th = "whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted";
const td = "whitespace-nowrap px-3 py-2.5 text-right tabular-nums";

/** Year-wise table: how the PF did each financial year. */
export function YearTable({ years }: { years: PfYearRow[] }) {
  const rows = [...years].reverse();
  const total = years.reduce(
    (s, y) => ({ employee: s.employee + y.employee, employer: s.employer + y.employer, withdrawn: s.withdrawn + y.withdrawn, interest: s.interest + y.interest, broughtIn: s.broughtIn + y.broughtIn }),
    { employee: 0, employer: 0, withdrawn: 0, interest: 0, broughtIn: 0 },
  );
  return (
    <section className="rounded-2xl border border-border bg-panel shadow-md" aria-label="Year-wise PF">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">How your PF is doing, year by year</h2>
        <span className="text-xs text-muted">Financial year April to March</span>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${th} sticky left-0 bg-panel text-left`}>Year</th>
              <th scope="col" className={`${th} text-right`}>Rate</th>
              <th scope="col" className={`${th} text-right`}>Opening</th>
              <th scope="col" className={`${th} text-right`}>You put in</th>
              <th scope="col" className={`${th} text-right`}>Company put in</th>
              <th scope="col" className={`${th} text-right`}>Withdrawn</th>
              <th scope="col" className={`${th} text-right`}>Interest</th>
              <th scope="col" className={`${th} text-right`}>Closing</th>
              <th scope="col" className={`${th} text-right`}>Growth</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((y) => {
              const rc = rateChip(y.rate, y.rateSource);
              return (
                <tr key={y.fyStart} className={`border-b border-border/50 ${y.running ? "bg-gold-wash" : ""}`}>
                  <td className={`sticky left-0 whitespace-nowrap border-l-2 bg-panel px-3 py-2.5 text-left font-medium ${y.running ? "border-l-gold" : "border-l-transparent"}`}>
                    {y.label}
                    {y.running && <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-gold-light">So far</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right"><Chip variant={rc.variant}>{rc.text}</Chip></td>
                  <td className={`${td} text-muted`} title={y.broughtIn > 0 ? "Includes the opening balance you entered" : undefined}>{money(y.opening + y.broughtIn)}</td>
                  <td className={td}>{money(y.employee)}</td>
                  <td className={td}>{money(y.employer)}</td>
                  <td className={`${td} ${y.withdrawn > 0 ? "text-neg" : "text-muted"}`}>{y.withdrawn > 0 ? `−${money(y.withdrawn)}` : "—"}</td>
                  <td className={`${td} text-pos`}>+{money(y.interest)}</td>
                  <td className={`${td} font-semibold`}>{money(y.closing)}</td>
                  <td className="px-3 py-2.5 text-right">
                    {y.growthPct === null ? (
                      <Chip variant="neutral">First year</Chip>
                    ) : (
                      <Chip variant={y.growthPct > 0 ? "green" : y.growthPct === 0 ? "amber" : "red"}>
                        {y.growthPct > 0 ? "🟢 +" : y.growthPct < 0 ? "🔴 " : "🟡 "}
                        {y.growthPct.toFixed(1)}%
                      </Chip>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="sticky left-0 bg-panel px-3 py-3 text-left">All years</td>
              <td colSpan={2} />
              <td className={td}>{money(total.employee)}</td>
              <td className={td}>{money(total.employer)}</td>
              <td className={`${td} ${total.withdrawn > 0 ? "text-neg" : "text-muted"}`}>{total.withdrawn > 0 ? `−${money(total.withdrawn)}` : "—"}</td>
              <td className={`${td} text-pos`}>+{money(total.interest)}</td>
              <td className={td}>{money(years[years.length - 1]?.closing ?? 0)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="px-5 py-3 text-[11px] text-muted">
        Rate: 🟢 8.25% or more · 🟡 8% to 8.24% · 🔴 below 8%. Growth = closing vs opening, including what went in and came out. Opening includes any opening balance you entered.
      </p>
    </section>
  );
}
