"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  BookRow,
  LifeEntryCategory,
  LifeEntryRow,
} from "@/lib/db/schema-types";
import type {
  HabitWithStats,
  PersonalNoteWithBook,
} from "@/lib/personal-space-data";
import type { YearInReviewData } from "@/lib/year-in-review-data";
import { AddBookModal } from "./AddBookModal";
import { AddNoteModal } from "./AddNoteModal";
import { CategorySummary, HomeSummary } from "./HomeSummary";
import { HabitsView } from "./HabitsView";
import { HomeView } from "./HomeView";
import { DreamView } from "./DreamView";
import { FinancialPlanView } from "./FinancialPlanView";
import { JournalView } from "./JournalView";
import { LibraryView } from "./LibraryView";
import { TravelView } from "./TravelView";
import { LifeCategoryView } from "./LifeCategoryView";
import { PersonalMemoriesPanel } from "./PersonalMemoriesPanel";
import { PersonalSpaceView } from "./PersonalSpaceView";
import { YearInReviewView } from "./YearInReviewView";

export type PersonalSpaceTab =
  | "home"
  | "next_action"
  | "travel"
  | "books"
  | "wishlist"
  | "dream"
  | "life"
  | "financial_plan"
  | "habits"
  | "things_to_experience"
  | "year_in_review";

const TABS: Array<{ key: PersonalSpaceTab; label: string }> = [
  { key: "home", label: "Home" },
  { key: "next_action", label: "Next Actions" },
  { key: "travel", label: "Travel" },
  { key: "books", label: "Books" },
  { key: "wishlist", label: "Wishlist" },
  { key: "dream", label: "Dream" },
  { key: "life", label: "Journal" },
  { key: "financial_plan", label: "Financial Plan" },
  { key: "habits", label: "Habits" },
  { key: "things_to_experience", label: "Things to Experience" },
  { key: "year_in_review", label: "Year in Review" },
];

const TAB_STORAGE_KEY = "mj.personalSpace.tab";

const CATEGORY_LABELS: Record<LifeEntryCategory, string> = {
  travel: "Travel",
  wishlist: "Wishlist",
  dream: "Dream",
  life: "Life",
  things_to_experience: "Things to Experience",
  financial_plan: "Financial Plan",
  next_action: "Next Actions",
};

function isLifeEntryCategory(tab: PersonalSpaceTab): tab is LifeEntryCategory {
  return tab in CATEGORY_LABELS;
}

export function PersonalSpaceTabs({
  books,
  notes,
  strategyTagNames,
  lifeEntriesByCategory,
  yearInReview,
  habits,
  currentNetWorth,
}: {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
  lifeEntriesByCategory: Record<LifeEntryCategory, LifeEntryRow[]>;
  yearInReview: YearInReviewData;
  habits: HabitWithStats[];
  currentNetWorth: number | null;
}) {
  const [tab, setTab] = useState<PersonalSpaceTab>("home");
  const [booksView, setBooksView] = useState<"shelves" | "notes">("shelves");
  const searchParams = useSearchParams();

  const genreOptions = useMemo(
    () =>
      Array.from(
        new Set(
          books.map((b) => b.genre).filter((g): g is string => Boolean(g)),
        ),
      ).sort(),
    [books],
  );

  useEffect(() => {
    // A link into a specific tab (e.g. from universal search) always wins
    // over whatever was last open here - that's the whole point of a deep
    // link. Only fall back to the remembered tab when there's no `?tab=`.
    const fromUrl = searchParams.get("tab");
    if (fromUrl && TABS.some((t) => t.key === fromUrl)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTab(fromUrl as PersonalSpaceTab);
      return;
    }
    try {
      const stored = window.localStorage.getItem(TAB_STORAGE_KEY);
      if (stored && TABS.some((t) => t.key === stored)) {
        setTab(stored as PersonalSpaceTab);
      }
    } catch {
      // localStorage unavailable (private window etc.) - default to "home".
    }
    // Only meant to run once, on first mount - searchParams is read once above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function choose(next: PersonalSpaceTab) {
    setTab(next);
    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  const summaries: CategorySummary[] = [
    {
      tab: "next_action",
      label: "Next Actions",
      count: lifeEntriesByCategory.next_action.filter((e) => !e.done).length,
      latest: [...lifeEntriesByCategory.next_action]
        .filter((e) => !e.done)
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "travel",
      label: "Travel",
      count: lifeEntriesByCategory.travel.length,
      latest: [...lifeEntriesByCategory.travel]
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "books",
      label: "Books",
      count: notes.length,
      latest: [...notes]
        .reverse()
        .slice(0, 3)
        .map((n) => n.insight),
    },
    {
      tab: "wishlist",
      label: "Wishlist",
      count: lifeEntriesByCategory.wishlist.length,
      latest: [...lifeEntriesByCategory.wishlist]
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "dream",
      label: "Dream",
      count: lifeEntriesByCategory.dream.length,
      latest: [...lifeEntriesByCategory.dream]
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "life",
      label: "Journal",
      count: lifeEntriesByCategory.life.length,
      latest: [...lifeEntriesByCategory.life]
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "things_to_experience",
      label: "Things to Experience",
      count: lifeEntriesByCategory.things_to_experience.length,
      latest: [...lifeEntriesByCategory.things_to_experience]
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "financial_plan",
      label: "Financial Plan",
      count: lifeEntriesByCategory.financial_plan.length,
      latest: [...lifeEntriesByCategory.financial_plan]
        .reverse()
        .slice(0, 3)
        .map((e) => e.title),
    },
    {
      tab: "habits",
      label: "Habits",
      count: habits.length,
      latest: habits
        .slice(0, 3)
        .map(
          (h) =>
            `${h.habit.name} - ${h.stats.currentStreak > 0 ? `🔥${h.stats.currentStreak}` : "no streak yet"}`,
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 border-b border-border pb-4">
        {TABS.map((t) => (
          <span
            key={t.key}
            role="button"
            tabIndex={0}
            onClick={() => choose(t.key)}
            onKeyDown={(e) => e.key === "Enter" && choose(t.key)}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
              tab === t.key
                ? "border-gold-border bg-gold-wash-strong text-gold-light"
                : "border-border-strong text-muted hover:text-text"
            }`}
          >
            {t.label}
          </span>
        ))}
      </div>

      {tab === "home" && (
        <HomeView
          lifeEntriesByCategory={lifeEntriesByCategory}
          books={books}
          habits={habits}
          onNavigate={choose}
        >
          <PersonalMemoriesPanel
            lifeEntriesByCategory={lifeEntriesByCategory}
            books={books}
            showUpcoming={false}
          />
          <div>
            <h3 className="mb-3 font-serif text-2xl font-semibold">
              Every section
            </h3>
            <HomeSummary summaries={summaries} onNavigate={choose} />
          </div>
        </HomeView>
      )}

      {tab === "books" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex gap-1 rounded-full border border-border-strong bg-panel p-1">
              {(
                [
                  ["shelves", "📚 Library shelves"],
                  ["notes", "✎ Notes & highlights"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBooksView(key)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    booksView === key
                      ? "bg-gold text-bg"
                      : "text-muted hover:text-text"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex gap-2.5">
              <AddBookModal genreOptions={genreOptions} />
              <AddNoteModal books={books} strategyTagNames={strategyTagNames} />
            </div>
          </div>
          {booksView === "shelves" ? (
            <LibraryView
              books={books}
              notes={notes}
              strategyTagNames={strategyTagNames}
            />
          ) : (
            <PersonalSpaceView
              books={books}
              notes={notes}
              strategyTagNames={strategyTagNames}
            />
          )}
        </>
      )}

      {tab === "year_in_review" && <YearInReviewView data={yearInReview} />}

      {tab === "habits" && <HabitsView habits={habits} />}

      {tab === "travel" && (
        <TravelView entries={lifeEntriesByCategory.travel} />
      )}

      {tab === "life" && <JournalView entries={lifeEntriesByCategory.life} />}

      {tab === "dream" && <DreamView entries={lifeEntriesByCategory.dream} />}

      {tab === "financial_plan" && (
        <FinancialPlanView
          entries={lifeEntriesByCategory.financial_plan}
          currentNetWorth={currentNetWorth}
        />
      )}

      {isLifeEntryCategory(tab) &&
        !["travel", "life", "dream", "financial_plan"].includes(tab) && (
          <LifeCategoryView
            category={tab}
            label={CATEGORY_LABELS[tab]}
            entries={lifeEntriesByCategory[tab]}
            currentNetWorth={
              tab === "financial_plan" ? currentNetWorth : undefined
            }
          />
        )}
    </div>
  );
}
