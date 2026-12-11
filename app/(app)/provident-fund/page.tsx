import { PageHeader } from "@/components/PageHeader";
import { AddEntryButton } from "@/components/provident-fund/EntryModal";
import { MonthTable } from "@/components/provident-fund/MonthTable";
import { InterestByMonth, PfOverview, YearBars, YearTable } from "@/components/provident-fund/PfViews";
import { Projection } from "@/components/provident-fund/Projection";
import { RatesModal } from "@/components/provident-fund/RatesModal";
import { verifySession } from "@/lib/auth/dal";
import { listPfEntries, listPfRates } from "@/lib/db/provident-fund";
import { addMonths, buildPfLedger, currentMonthIst, fyOf, rateForFy } from "@/lib/provident-fund";

export default async function ProvidentFundPage() {
  const session = await verifySession();
  const [entries, userRates] = await Promise.all([listPfEntries(session.userId), listPfRates(session.userId)]);
  const now = currentMonthIst();
  const currentFy = fyOf(now);
  const ledger = buildPfLedger(entries, userRates, now);
  const last = ledger.totals.lastContribution;
  const nextMonth = last ? addMonths(last.month, 1) : now;
  const suggestion = last ? { employee: last.employee, employer: last.employer } : null;
  const firstFy = ledger.years[0]?.fyStart ?? currentFy;
  const rateYears = Array.from({ length: Math.max(currentFy, ledger.years.at(-1)?.fyStart ?? currentFy) - firstFy + 1 }, (_, i) => firstFy + i);

  return (
    <>
      <PageHeader
        title="Provident Fund"
        subtitle="Your EPF month by month: your share, the company's share, and the interest it earns"
        actions={
          <>
            <RatesModal years={rateYears} userRates={userRates} />
            {entries.length > 0 && <AddEntryButton defaultMonth={now} kind="withdrawal" label="− Withdrawal" />}
            <AddEntryButton defaultMonth={nextMonth} suggestion={suggestion} />
          </>
        }
      />

      {entries.length === 0 ? (
        <section className="mj-wealth-card rounded-2xl border p-6 sm:p-8" aria-label="Start tracking your PF">
          <h2 className="font-serif text-2xl font-semibold">Start tracking your PF</h2>
          <ol className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <li className="rounded-xl border border-border bg-panel-alt p-4">
              <b className="text-gold-light">1 · Opening balance</b>
              <p className="mt-1 text-muted">Your share and the company&apos;s share from the EPFO passbook, for the month you start.</p>
            </li>
            <li className="rounded-xl border border-border bg-panel-alt p-4">
              <b className="text-gold-light">2 · Monthly contributions</b>
              <p className="mt-1 text-muted">Add one month and repeat it for as many months as it stayed the same.</p>
            </li>
            <li className="rounded-xl border border-border bg-panel-alt p-4">
              <b className="text-gold-light">3 · Withdrawals</b>
              <p className="mt-1 text-muted">Interest is worked out EPFO-style and recalculated around every withdrawal.</p>
            </li>
          </ol>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <AddEntryButton defaultMonth={now} kind="opening_balance" label="+ Add opening balance" />
            <AddEntryButton defaultMonth={now} label="+ Add monthly contribution" />
          </div>
        </section>
      ) : (
        <>
          <PfOverview ledger={ledger} currentFy={currentFy} />
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <InterestByMonth months={ledger.months} />
            <YearBars years={ledger.years} />
          </div>
          <YearTable years={ledger.years} />
          <MonthTable months={ledger.months} entries={entries} currentMonth={now} />
          <Projection
            state={ledger.state}
            from={ledger.asOf ?? now}
            monthly={suggestion ?? { employee: 0, employer: 0 }}
            rate={rateForFy(currentFy, userRates).rate}
          />
          <p className="px-1 text-[11px] leading-relaxed text-muted">
            How interest is worked out (EPFO method): each month&apos;s interest = balance × yearly rate ÷ 12. A month&apos;s contribution starts earning the next month, a withdrawal stops earning in its own month, and the year&apos;s interest is added to the balance at the end of March. EPFO&apos;s own figures can differ by a few rupees because of rounding and when they post entries.
          </p>
        </>
      )}
    </>
  );
}
