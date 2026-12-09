"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { decodeReadDate } from "@/lib/personal-space/read-date";
import type {
  BookRow,
  LifeEntryCategory,
  LifeEntryRow,
} from "@/lib/db/schema-types";

const CATEGORY_LABELS: Record<LifeEntryCategory, string> = {
  travel: "Travel",
  wishlist: "Wishlist",
  dream: "Dream",
  life: "Life",
  things_to_experience: "Things to Experience",
  financial_plan: "Financial Plan",
  next_action: "Next Actions",
};

interface UpcomingItem {
  id: string;
  title: string;
  categoryLabel: string;
  dateIso: string;
  daysUntil: number;
  href: string;
}

interface MemoryItem {
  id: string;
  label: string;
  yearsAgo: number;
  href: string;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00`);
  const to = new Date(`${toIso}T00:00:00`);
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

function isSameMonthDay(dateIso: string, monthDay: string): boolean {
  return dateIso.slice(5, 10) === monthDay;
}

function daysUntilLabel(days: number): { text: string; className: string } {
  if (days < 0)
    return { text: `${Math.abs(days)}d overdue`, className: "text-neg" };
  if (days === 0) return { text: "Today", className: "text-neg" };
  if (days <= 7) return { text: `in ${days}d`, className: "text-warn" };
  return { text: `in ${days}d`, className: "text-pos" };
}

export function PersonalMemoriesPanel({
  lifeEntriesByCategory,
  books,
  showUpcoming = true,
}: {
  lifeEntriesByCategory: Record<LifeEntryCategory, LifeEntryRow[]>;
  books: BookRow[];
  /** Home shows its own full agenda, so it turns this list off. */
  showUpcoming?: boolean;
}) {
  const router = useRouter();
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayMonthDay = todayIso.slice(5, 10);
  const currentYear = Number(todayIso.slice(0, 4));

  const upcoming = useMemo<UpcomingItem[]>(() => {
    const items: UpcomingItem[] = [];
    if (!showUpcoming) return items;
    for (const category of Object.keys(
      lifeEntriesByCategory,
    ) as LifeEntryCategory[]) {
      for (const entry of lifeEntriesByCategory[category]) {
        if (entry.done) continue;
        const dateIso =
          category === "travel" ? entry.start_date : entry.target_date;
        if (!dateIso) continue;
        items.push({
          id: entry.id,
          title: entry.title,
          categoryLabel: CATEGORY_LABELS[category],
          dateIso,
          daysUntil: daysBetween(todayIso, dateIso),
          href: `/personal-space?tab=${category}`,
        });
      }
    }
    return items.sort((a, b) => a.daysUntil - b.daysUntil).slice(0, 5);
  }, [lifeEntriesByCategory, todayIso, showUpcoming]);

  const memories = useMemo<MemoryItem[]>(() => {
    const items: MemoryItem[] = [];
    for (const category of Object.keys(
      lifeEntriesByCategory,
    ) as LifeEntryCategory[]) {
      for (const entry of lifeEntriesByCategory[category]) {
        if (isSameMonthDay(entry.created_at, todayMonthDay)) {
          const year = Number(entry.created_at.slice(0, 4));
          if (year < currentYear) {
            items.push({
              id: `added-${entry.id}`,
              label: `You added "${entry.title}" to ${CATEGORY_LABELS[category]}`,
              yearsAgo: currentYear - year,
              href: `/personal-space?tab=${category}`,
            });
          }
        }
      }
    }
    for (const book of books) {
      const addedYear = Number(book.created_at.slice(0, 4));
      if (
        isSameMonthDay(book.created_at, todayMonthDay) &&
        addedYear < currentYear
      ) {
        items.push({
          id: `added-book-${book.id}`,
          label: `You added "${book.title}" to your reading list`,
          yearsAgo: currentYear - addedYear,
          href: "/personal-space?tab=books",
        });
      }
      // Only books logged to the exact day: a year-only back entry has no "on this day".
      if (
        book.finished_at &&
        decodeReadDate(book.finished_at)?.precision === "day" &&
        isSameMonthDay(book.finished_at, todayMonthDay)
      ) {
        const finishedYear = Number(book.finished_at.slice(0, 4));
        if (finishedYear < currentYear) {
          items.push({
            id: `finished-${book.id}`,
            label: `You finished reading "${book.title}"`,
            yearsAgo: currentYear - finishedYear,
            href: "/personal-space?tab=books",
          });
        }
      }
    }
    return items.sort((a, b) => a.yearsAgo - b.yearsAgo).slice(0, 5);
  }, [lifeEntriesByCategory, books, todayMonthDay, currentYear]);

  if (upcoming.length === 0 && memories.length === 0) return null;

  return (
    <div className="mj-fade-in grid grid-cols-1 gap-4 lg:grid-cols-2">
      {upcoming.length > 0 && (
        <section className="rounded-xl border border-border bg-panel p-4">
          <h3 className="mb-2.5 flex items-center gap-1.5 font-serif text-base font-semibold">
            <span aria-hidden="true">🗓️</span> Coming up
          </h3>
          <ul className="flex flex-col gap-2">
            {upcoming.map((item) => {
              const { text, className } = daysUntilLabel(item.daysUntil);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => router.push(item.href)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-panel-alt"
                  >
                    <span className="min-w-0 truncate">
                      {item.title}{" "}
                      <span className="text-xs text-muted">
                        · {item.categoryLabel}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-xs font-semibold ${className}`}
                    >
                      {text}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {memories.length > 0 && (
        <section className="rounded-xl border border-border bg-panel p-4">
          <h3 className="mb-2.5 flex items-center gap-1.5 font-serif text-base font-semibold">
            <span aria-hidden="true">✨</span> On this day
          </h3>
          <ul className="flex flex-col gap-2">
            {memories.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => router.push(item.href)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-panel-alt"
                >
                  <span className="min-w-0 truncate">{item.label}</span>
                  <span className="shrink-0 text-xs text-gold-light">
                    {item.yearsAgo} {item.yearsAgo === 1 ? "year" : "years"} ago
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
