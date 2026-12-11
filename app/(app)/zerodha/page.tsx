import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { InvestmentModal } from "@/components/zerodha/InvestmentModal";
import { CombinedTable, InvestmentCard, ZerodhaSummary } from "@/components/zerodha/ZerodhaViews";
import { verifySession } from "@/lib/auth/dal";
import { listZerodhaInvestments } from "@/lib/db/zerodha";
import { combineProjections, projectInvestment } from "@/lib/zerodha-plan";

export default async function ZerodhaPage() {
  const session = await verifySession();
  const investments = await listZerodhaInvestments(session.userId);
  const items = investments.map((inv) => ({ inv, start_year: inv.start_year, amount: inv.amount, projection: projectInvestment(inv) }));
  const combined = combineProjections(items);
  const thisYear = new Date().getFullYear();
  const last = combined.at(-1);
  const sum = (f: (p: (typeof items)[number]) => number) => items.reduce((s, i) => s + f(i), 0);

  return (
    <>
      <PageHeader
        title="Zerodha"
        subtitle="What you put in, the return you aim for, and how much of the original amount stays invested each year"
        actions={<InvestmentModal trigger="add" />}
      />

      {items.length === 0 ? (
        <EmptyState>No amounts yet. Click &ldquo;+ Add new amount&rdquo; to plan your first one.</EmptyState>
      ) : (
        <>
          <ZerodhaSummary
            invested={sum((i) => i.amount)}
            finalValue={last?.closing ?? 0}
            finalYear={last?.year ?? thisYear}
            thisYearEarning={combined.find((r) => r.year === thisYear)?.earning ?? 0}
            thisYear={thisYear}
            retained={sum((i) => i.projection.totalRetained)}
            withdrawn={sum((i) => i.projection.totalWithdrawn)}
            count={items.length}
          />
          {items.length > 1 && <CombinedTable rows={combined} thisYear={thisYear} />}
          {items.map((i) => (
            <InvestmentCard key={i.inv.id} investment={i.inv} projection={i.projection} thisYear={thisYear} />
          ))}
        </>
      )}
    </>
  );
}
