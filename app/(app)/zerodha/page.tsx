import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { InvestmentModal } from "@/components/zerodha/InvestmentModal";
import { CombinedTable, InvestmentCard, ZerodhaSummary } from "@/components/zerodha/ZerodhaViews";
import { verifySession } from "@/lib/auth/dal";
import type { Market } from "@/lib/db/schema-types";
import { listZerodhaInvestments } from "@/lib/db/zerodha";
import { getUsdInrRate } from "@/lib/usd-inr";
import { combineProjections, convertInvestment, projectInvestment } from "@/lib/zerodha-plan";

const pill = (on: boolean) =>
  `flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors ${
    on ? "bg-gold text-bg" : "text-muted hover:text-text"
  }`;

export default async function ZerodhaPage({ searchParams }: { searchParams: Promise<{ market?: string; show?: string }> }) {
  const session = await verifySession();
  const params = await searchParams;
  const market: Market = params.market === "US" ? "US" : "IN";
  const [all, rate] = await Promise.all([listZerodhaInvestments(session.userId), market === "US" ? getUsdInrRate() : Promise.resolve(null)]);
  const investments = all.filter((inv) => inv.market === market);
  // US amounts can be shown in rupees at the live rate; everything scales exactly (see convertInvestment).
  const inInr = market === "US" && params.show === "INR" && rate !== null;
  const cur: Market = market === "US" && !inInr ? "US" : "IN";

  const items = investments.map((inv) => {
    const shown = inInr ? convertInvestment(inv, rate!) : inv;
    return { inv, shown, start_year: inv.start_year, amount: shown.amount, projection: projectInvestment(shown) };
  });
  const combined = combineProjections(items);
  const thisYear = new Date().getFullYear();
  const last = combined.at(-1);
  const sum = (f: (p: (typeof items)[number]) => number) => items.reduce((s, i) => s + f(i), 0);
  const countIn = all.filter((i) => i.market !== "US").length;
  const countUs = all.length - countIn;

  return (
    <>
      <PageHeader
        title="Zerodha"
        subtitle="What you put in, the return you aim for, and how much of the original amount stays invested each year"
        actions={<InvestmentModal trigger="add" market={market} />}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Market" className="flex rounded-lg border border-border bg-panel p-1">
          <Link href="/zerodha" className={pill(market === "IN")} aria-current={market === "IN" ? "page" : undefined}>
            🇮🇳 Indian Market ₹ <span className="text-xs font-medium opacity-70">{countIn}</span>
          </Link>
          <Link href="/zerodha?market=US" className={pill(market === "US")} aria-current={market === "US" ? "page" : undefined}>
            🇺🇸 US Market $ <span className="text-xs font-medium opacity-70">{countUs}</span>
          </Link>
        </nav>
        {market === "US" && (
          <div className="flex flex-wrap items-center gap-3">
            <span data-privacy-skip className="text-xs text-muted" title="Live USD/INR rate (Yahoo, about 15 min delayed)">
              {rate !== null ? `Live rate: 1 USD = ₹${rate.toFixed(2)}` : "Live USD/INR rate unavailable right now"}
            </span>
            <div className="flex rounded-lg border border-border bg-panel p-1" role="group" aria-label="Show amounts in">
              <Link href="/zerodha?market=US" className={pill(!inInr)}>Show in $</Link>
              {rate !== null ? (
                <Link href="/zerodha?market=US&show=INR" className={pill(inInr)}>Show in ₹</Link>
              ) : (
                <span className={`${pill(false)} cursor-not-allowed opacity-50`}>Show in ₹</span>
              )}
            </div>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState>
          No {market === "US" ? "US" : "Indian"} market amounts yet. Click &ldquo;+ Add new amount&rdquo; to plan your first one.
        </EmptyState>
      ) : (
        <>
          <ZerodhaSummary
            cur={cur}
            invested={sum((i) => i.amount)}
            finalValue={last?.closing ?? 0}
            finalYear={last?.year ?? thisYear}
            thisYearEarning={combined.find((r) => r.year === thisYear)?.earning ?? 0}
            thisYear={thisYear}
            retained={sum((i) => i.projection.totalRetained)}
            withdrawn={sum((i) => i.projection.totalWithdrawn)}
            count={items.length}
          />
          {inInr && (
            <p className="-mt-2 text-xs text-muted">
              Shown in rupees at today&apos;s live rate. Your amounts stay saved in dollars; Edit always works in dollars.
            </p>
          )}
          {items.length > 1 && <CombinedTable rows={combined} thisYear={thisYear} cur={cur} />}
          {items.map((i) => (
            <InvestmentCard key={i.inv.id} investment={i.inv} shown={i.shown} projection={i.projection} thisYear={thisYear} cur={cur} />
          ))}
        </>
      )}
    </>
  );
}
