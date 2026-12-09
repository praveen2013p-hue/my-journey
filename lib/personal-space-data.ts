/**
 * Server-side data assembly for the Personal Space page (direct ask).
 * Mirrors the pattern in lib/capital-tracker-data.ts: this does the DB
 * reads and joins, the page component just renders.
 */

import { listBooks } from "./db/books";
import { listAllHabitCompletions, listHabits } from "./db/habits";
import { listLifeEntries } from "./db/life-entries";
import { listMutualFundProfiles } from "./db/mutual-fund-profiles";
import { listMutualFundEntries } from "./db/mutual-funds";
import { listNpsEntries } from "./db/nps";
import { listAllPersonalNotes } from "./db/personal-notes";
import { isWordNote } from "./inspiration/daily";
import type { BookRow, HabitRow, LifeEntryCategory, LifeEntryRow, PersonalNoteRow } from "./db/schema-types";
import { computeHabitStats, periodKeyFor, type HabitStats } from "./habit-stats";
import { buildMutualFundView } from "./mutual-fund-stats";
import { computeNetWorthView, type NetWorthEntity } from "./net-worth-stats";
import { buildNpsView } from "./nps-stats";
import { listStrategyTags } from "./db/strategy-tags";
import { getYearInReviewData, type YearInReviewData } from "./year-in-review-data";

export interface PersonalNoteWithBook extends PersonalNoteRow {
  bookTitle: string | null;
  bookAuthor: string | null;
}

export const LIFE_ENTRY_CATEGORIES: LifeEntryCategory[] = [
  "travel",
  "wishlist",
  "dream",
  "life",
  "things_to_experience",
  "financial_plan",
  "next_action",
];

export interface HabitWithStats {
  habit: HabitRow;
  stats: HabitStats;
  /** This habit's own last-year completion history (371 days = 53 heatmap weeks), as period keys - enough for the heatmap without shipping every completion ever. */
  recentCompletedPeriods: string[];
}

export interface PersonalSpacePageData {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
  lifeEntriesByCategory: Record<LifeEntryCategory, LifeEntryRow[]>;
  yearInReview: YearInReviewData;
  habits: HabitWithStats[];
  /** Combined Mutual Funds + NPS net worth, for the Financial Plan tab's "where you actually stand" banner - null when there's nothing to show yet. Read-only context, not linked to any specific goal (DECISIONS.md: auto-matching a goal to the "right" figure isn't reliable enough to guess). */
  currentNetWorth: number | null;
}

async function getCurrentNetWorth(userId: string): Promise<number | null> {
  const [profiles, npsEntries] = await Promise.all([listMutualFundProfiles(userId), listNpsEntries(userId)]);
  const mfEntriesByProfile = await Promise.all(profiles.map((profile) => listMutualFundEntries(userId, profile.id)));

  const entities: NetWorthEntity[] = profiles.map((profile, i) => {
    const { dashboard, rows } = buildMutualFundView(mfEntriesByProfile[i]);
    return { name: profile.name, kind: "mutual_fund", dashboard, rows, href: `/mutual-funds?profile=${profile.id}` };
  });
  const npsView = buildNpsView(npsEntries);
  entities.push({ name: "NPS", kind: "nps", dashboard: npsView.dashboard, rows: npsView.rows, href: "/nps" });

  return computeNetWorthView(entities).dashboard.currentValue;
}

export async function getPersonalSpacePageData(userId: string): Promise<PersonalSpacePageData> {
  const [books, notes, strategyTags, lifeEntries, habits, habitCompletions, currentNetWorth] = await Promise.all([
    listBooks(userId),
    listAllPersonalNotes(userId),
    listStrategyTags(userId),
    listLifeEntries(userId),
    listHabits(userId),
    listAllHabitCompletions(userId),
    getCurrentNetWorth(userId),
  ]);

  const bookById = new Map(books.map((b) => [b.id, b]));
  // Word-of-the-day sentences live in personal_notes too (lib/db/word-sentences.ts) but belong to the Dashboard.
  const notesWithBook: PersonalNoteWithBook[] = notes.filter((n) => !isWordNote(n.page_ref)).map((n) => {
    const book = n.book_id ? bookById.get(n.book_id) : undefined;
    return { ...n, bookTitle: book?.title ?? null, bookAuthor: book?.author ?? null };
  });

  const lifeEntriesByCategory = Object.fromEntries(
    LIFE_ENTRY_CATEGORIES.map((category) => [category, lifeEntries.filter((e) => e.category === category)]),
  ) as Record<LifeEntryCategory, LifeEntryRow[]>;

  const yearInReview = await getYearInReviewData(userId, books, lifeEntriesByCategory);

  const todayIso = new Date().toISOString().slice(0, 10);
  const completionsByHabit = new Map<string, string[]>();
  for (const c of habitCompletions) {
    const list = completionsByHabit.get(c.habit_id) ?? [];
    list.push(c.period_key);
    completionsByHabit.set(c.habit_id, list);
  }
  const cutoffPeriodKey = (() => {
    const d = new Date(`${todayIso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 371);
    return d.toISOString().slice(0, 10);
  })();
  const habitsWithStats: HabitWithStats[] = habits.map((habit) => {
    const completed = completionsByHabit.get(habit.id) ?? [];
    return {
      habit,
      stats: computeHabitStats(habit, completed, todayIso),
      recentCompletedPeriods: completed.filter((k) => k >= cutoffPeriodKey),
    };
  });

  return {
    books,
    notes: notesWithBook,
    strategyTagNames: strategyTags.map((t) => t.name),
    lifeEntriesByCategory,
    yearInReview,
    habits: habitsWithStats,
    currentNetWorth,
  };
}

export { periodKeyFor };
