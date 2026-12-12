/**
 * Server-side aggregation for Personal Space's "Year in Review" tab (direct
 * ask: "make the website more personal and useful" -> a yearly recap tying
 * trading and personal-space data together). Mirrors the pattern in
 * lib/capital-tracker-data.ts/lib/personal-space-data.ts: this does the
 * reads and math, the view component just renders.
 *
 * `LifeEntryRow` has no "done at" timestamp (only `created_at`), so a
 * dream/wishlist/etc item's completion can't be attributed to a specific
 * year without guessing - the per-year section only uses fields that
 * genuinely carry a date (book `finished_at`, travel `start_date`, trade
 * `sellDate`, and `created_at` for "entries added"). Lifetime completion
 * counts are shown separately, explicitly labeled as all-time.
 */

import { matchFifoLots } from "./fifo";
import { listTradeExecutions } from "./db/trade-executions";
import type { BookRow, LifeEntryCategory, LifeEntryRow, Market, TradeExecutionRow } from "./db/schema-types";
import { LIFE_ENTRY_CATEGORIES } from "./personal-space-data";

export interface YearRealizedPnl {
  market: Market;
  pnlAbs: number;
  closedTrades: number;
}

export interface YearStats {
  year: string;
  booksFinished: BookRow[];
  trips: LifeEntryRow[];
  entriesAddedByCategory: Record<LifeEntryCategory, number>;
  realizedPnl: YearRealizedPnl[];
}

export interface AllTimeStats {
  tripsVisited: number;
  wishlistGot: number;
  dreamsAchieved: number;
  lifeGoalsDone: number;
  thingsExperienced: number;
  booksFinished: number;
  financialGoalsAchieved: number;
  actionsCompleted: number;
}

export interface YearInReviewData {
  /** Descending - most recent year first. Always includes the current year, even with nothing in it yet. */
  years: YearStats[];
  allTime: AllTimeStats;
}

function yearOf(dateIso: string): string {
  return dateIso.slice(0, 4);
}

/** US + IN trade executions, the only database reads the Year in Review needs. */
export function loadYearInReviewExecutions(userId: string): Promise<[TradeExecutionRow[], TradeExecutionRow[]]> {
  return Promise.all([listTradeExecutions(userId, "US"), listTradeExecutions(userId, "IN")]);
}

export async function getYearInReviewData(
  userId: string,
  books: BookRow[],
  lifeEntriesByCategory: Record<LifeEntryCategory, LifeEntryRow[]>,
  /** Already-started reads of both markets' executions (Personal Space starts them with its other reads). */
  executions?: Promise<[TradeExecutionRow[], TradeExecutionRow[]]>,
): Promise<YearInReviewData> {
  const [usExecutions, inExecutions] = await (executions ?? loadYearInReviewExecutions(userId));

  const pnlByYear = new Map<string, YearRealizedPnl[]>();
  for (const [market, executions] of [
    ["US", usExecutions],
    ["IN", inExecutions],
  ] as const) {
    const { closedLots } = matchFifoLots(executions);
    const byYear = new Map<string, { pnlAbs: number; closedTrades: number }>();
    for (const lot of closedLots) {
      const year = yearOf(lot.sellDate);
      const agg = byYear.get(year) ?? { pnlAbs: 0, closedTrades: 0 };
      agg.pnlAbs += lot.pnlAbs;
      agg.closedTrades += 1;
      byYear.set(year, agg);
    }
    for (const [year, agg] of byYear) {
      const list = pnlByYear.get(year) ?? [];
      list.push({ market, pnlAbs: Math.round(agg.pnlAbs * 100) / 100, closedTrades: agg.closedTrades });
      pnlByYear.set(year, list);
    }
  }

  const allEntries = Object.values(lifeEntriesByCategory).flat();
  const years = new Set<string>([String(new Date().getFullYear())]);
  for (const book of books) if (book.finished_at) years.add(yearOf(book.finished_at));
  for (const entry of allEntries) years.add(yearOf(entry.created_at));
  for (const trip of lifeEntriesByCategory.travel) if (trip.start_date) years.add(yearOf(trip.start_date));
  for (const year of pnlByYear.keys()) years.add(year);

  const yearStats: YearStats[] = Array.from(years)
    .sort((a, b) => (a < b ? 1 : -1))
    .map((year) => {
      const entriesAddedByCategory = Object.fromEntries(
        LIFE_ENTRY_CATEGORIES.map((category) => [
          category,
          lifeEntriesByCategory[category].filter((e) => yearOf(e.created_at) === year).length,
        ]),
      ) as Record<LifeEntryCategory, number>;

      return {
        year,
        booksFinished: books.filter((b) => b.finished_at && yearOf(b.finished_at) === year),
        trips: lifeEntriesByCategory.travel.filter((e) => e.start_date && yearOf(e.start_date) === year),
        entriesAddedByCategory,
        realizedPnl: pnlByYear.get(year) ?? [],
      };
    });

  const doneCount = (category: LifeEntryCategory) => lifeEntriesByCategory[category].filter((e) => e.done).length;

  return {
    years: yearStats,
    allTime: {
      tripsVisited: doneCount("travel"),
      wishlistGot: doneCount("wishlist"),
      dreamsAchieved: doneCount("dream"),
      lifeGoalsDone: doneCount("life"),
      thingsExperienced: doneCount("things_to_experience"),
      booksFinished: books.filter((b) => b.status === "finished").length,
      financialGoalsAchieved: doneCount("financial_plan"),
      actionsCompleted: doneCount("next_action"),
    },
  };
}
