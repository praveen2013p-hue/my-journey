"use client";

import { useState } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { LifeEntryCategory } from "@/lib/db/schema-types";
import type { YearInReviewData } from "@/lib/year-in-review-data";

const CATEGORY_LABELS: Record<LifeEntryCategory, string> = {
  travel: "Travel",
  wishlist: "Wishlist",
  dream: "Dream",
  life: "Life",
  things_to_experience: "Things to Experience",
  financial_plan: "Financial Plan",
  next_action: "Next Actions",
};

function currencySymbol(market: "US" | "IN"): string {
  return market === "US" ? "$" : "₹";
}

function formatMoney(amount: number, market: "US" | "IN"): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}${currencySymbol(market)}${Math.abs(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function pnlColor(amount: number): string {
  if (amount > 0) return "text-pos";
  if (amount < 0) return "text-neg";
  return "text-muted";
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function YearInReviewView({ data }: { data: YearInReviewData }) {
  const [selectedYear, setSelectedYear] = useState(data.years[0]?.year ?? String(new Date().getFullYear()));
  const year = data.years.find((y) => y.year === selectedYear) ?? data.years[0];

  const totalNewEntries = year
    ? Object.values(year.entriesAddedByCategory).reduce((sum, n) => sum + n, 0)
    : 0;
  const maxEntryCount = year ? Math.max(1, ...Object.values(year.entriesAddedByCategory)) : 1;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        {data.years.map((y) => (
          <button
            key={y.year}
            type="button"
            onClick={() => setSelectedYear(y.year)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
              selectedYear === y.year
                ? "border-gold-border bg-gold-wash-strong text-gold-light"
                : "border-border-strong text-muted hover:text-text"
            }`}
          >
            {y.year}
          </button>
        ))}
      </div>

      {year && (
        <div className="mj-fade-in flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Trips" value={String(year.trips.length)} />
            <StatTile label="Books finished" value={String(year.booksFinished.length)} />
            <StatTile label="New entries" value={String(totalNewEntries)} />
            <StatTile
              label="Trades closed"
              value={String(year.realizedPnl.reduce((sum, r) => sum + r.closedTrades, 0))}
            />
          </div>

          {year.realizedPnl.length > 0 && (
            <section className="rounded-xl border border-border bg-panel p-4">
              <h3 className="mb-2.5 font-serif text-base font-semibold">Trading, {year.year}</h3>
              <div className="flex flex-col gap-2">
                {year.realizedPnl.map((r) => (
                  <div key={r.market} className="flex items-center justify-between text-sm">
                    <span className="text-muted">{r.market === "US" ? "US Market" : "Indian Market"} - realized P&L</span>
                    <span className={`font-semibold tabular-nums ${pnlColor(r.pnlAbs)}`}>
                      {formatMoney(r.pnlAbs, r.market)}
                      <span className="ml-1.5 text-xs text-muted">({r.closedTrades} trades)</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {year.booksFinished.length > 0 && (
            <section className="rounded-xl border border-border bg-panel p-4">
              <h3 className="mb-2.5 font-serif text-base font-semibold">Books finished, {year.year}</h3>
              <ul className="flex flex-col gap-2">
                {year.booksFinished.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">
                      {b.title}
                      {b.author && <span className="text-muted"> · {b.author}</span>}
                    </span>
                    {b.rating && (
                      <span className="shrink-0 text-gold-light">{"★".repeat(b.rating)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {year.trips.length > 0 && (
            <section className="rounded-xl border border-border bg-panel p-4">
              <h3 className="mb-2.5 font-serif text-base font-semibold">Trips, {year.year}</h3>
              <ul className="flex flex-col gap-2">
                {year.trips.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">
                      {t.title}
                      {t.location && <span className="text-muted"> · {t.location}</span>}
                    </span>
                    {t.start_date && <span className="shrink-0 text-xs text-muted">{formatDate(t.start_date)}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {totalNewEntries > 0 && (
            <section className="rounded-xl border border-border bg-panel p-4">
              <h3 className="mb-2.5 font-serif text-base font-semibold">New entries by section, {year.year}</h3>
              <div className="flex flex-col gap-1.5">
                {(Object.keys(year.entriesAddedByCategory) as LifeEntryCategory[])
                  .filter((c) => year.entriesAddedByCategory[c] > 0)
                  .map((c) => (
                    <div key={c} className="flex items-center gap-2 text-xs">
                      <span className="w-36 shrink-0 truncate text-muted">{CATEGORY_LABELS[c]}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-chip-neutral">
                        <div
                          className="h-full rounded-full bg-gold"
                          style={{ width: `${(year.entriesAddedByCategory[c] / maxEntryCount) * 100}%` }}
                        />
                      </div>
                      <span className="w-4 shrink-0 text-right text-muted">{year.entriesAddedByCategory[c]}</span>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {year.trips.length === 0 &&
            year.booksFinished.length === 0 &&
            totalNewEntries === 0 &&
            year.realizedPnl.length === 0 && <EmptyState>Nothing recorded for {year.year} yet.</EmptyState>}
        </div>
      )}

      <section className="rounded-xl border border-gold-border/40 bg-gold-wash p-4">
        <h3 className="mb-2.5 font-serif text-base font-semibold">All-time, so far</h3>
        <div className="flex flex-wrap gap-2">
          <Chip variant="gold">{data.allTime.tripsVisited} trips visited</Chip>
          <Chip variant="gold">{data.allTime.booksFinished} books finished</Chip>
          <Chip variant="gold">{data.allTime.dreamsAchieved} dreams achieved</Chip>
          <Chip variant="gold">{data.allTime.wishlistGot} wishlist items got</Chip>
          <Chip variant="gold">{data.allTime.lifeGoalsDone} life goals done</Chip>
          <Chip variant="gold">{data.allTime.thingsExperienced} things experienced</Chip>
          <Chip variant="gold">{data.allTime.financialGoalsAchieved} financial goals achieved</Chip>
          <Chip variant="gold">{data.allTime.actionsCompleted} actions completed</Chip>
        </div>
      </section>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-panel p-3.5 transition-transform duration-200 hover:-translate-y-0.5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-text">{value}</p>
    </div>
  );
}
