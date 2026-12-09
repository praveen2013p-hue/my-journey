"use client";

import { readYear } from "@/lib/personal-space/read-date";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Carousel } from "@/components/Carousel";
import type {
  BookRow,
  LifeEntryCategory,
  LifeEntryRow,
} from "@/lib/db/schema-types";
import type { HabitWithStats } from "@/lib/personal-space-data";
import {
  AGENDA_GROUP_LABELS,
  buildAgenda,
  daysBetween,
  groupAgenda,
  relativeDays,
  type AgendaItem,
} from "@/lib/personal-space/agenda";
import {
  destinationGradient,
  tripNights,
  tripPhase,
} from "@/lib/personal-space/travel";
import { spineStyle } from "@/lib/personal-space/library";
import { excerpt, readingMinutes } from "@/lib/personal-space/journal";
import { dreamProgress, parseDreamNote } from "@/lib/personal-space/milestones";
import { shortRupees } from "@/lib/personal-space/finance";
import { splitTripNote } from "@/lib/personal-space/trip-plan";
import type { PersonalSpaceTab } from "./PersonalSpaceTabs";

/*
 * Home = a magazine-style front page for Personal Space:
 *  1. an auto-playing "glimpse" carousel, one slide per section that has
 *     something in it (next trip, reading desk, latest post, habits today,
 *     dreams, money goals, wishlist, next actions, experiences);
 *  2. "Coming up": every dated thing across sections, in date order,
 *     grouped Overdue / Today / This week / This month / Later.
 * Pure presentation over data the page already loads; no new queries.
 */

const CATEGORY_META: Record<
  LifeEntryCategory,
  { icon: string; label: string; tone: string }
> = {
  travel: { icon: "✈︎", label: "Travel", tone: "#1d6fa5" },
  wishlist: { icon: "🎁", label: "Wishlist", tone: "#b5527a" },
  dream: { icon: "🌠", label: "Dream", tone: "#7a5cc8" },
  life: { icon: "✍︎", label: "Journal", tone: "#9a6a3a" },
  things_to_experience: { icon: "🎟", label: "Experience", tone: "#c46a2b" },
  financial_plan: { icon: "₹", label: "Money goal", tone: "#2f8a5b" },
  next_action: { icon: "☑︎", label: "Next action", tone: "#b8892c" },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmtDay(iso: string): { day: string; month: string; weekday: string } {
  const d = new Date(`${iso}T00:00:00`);
  return {
    day: String(d.getDate()),
    month: d.toLocaleDateString("en-IN", { month: "short" }),
    weekday: d.toLocaleDateString("en-IN", { weekday: "short" }),
  };
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/* ---------- slide shell ---------- */

function Slide({
  eyebrow,
  title,
  cta,
  onOpen,
  background,
  photo,
  dark = true,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  cta: string;
  onOpen: () => void;
  background: string;
  photo?: string | null;
  dark?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`ps-glimpse relative flex h-full min-h-[300px] flex-col overflow-hidden rounded-2xl sm:h-[320px] ${dark ? "text-white" : "text-[#2a1d05]"}`}
    >
      <div className="ps-glimpse-bg absolute inset-0" style={{ background }} />
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          className="ps-glimpse-bg absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div
        className={`absolute inset-0 ${dark ? "bg-gradient-to-r from-black/70 via-black/35 to-transparent" : ""}`}
      />
      <div className="relative flex flex-1 flex-col justify-between gap-4 p-6 sm:p-8">
        <div className="ps-glimpse-rise">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] opacity-75">
            {eyebrow}
          </p>
          <h3 className="mt-1 max-w-xl font-serif text-3xl font-semibold leading-tight sm:text-4xl">
            {title}
          </h3>
        </div>
        <div className="ps-glimpse-rise ps-glimpse-rise-2 flex flex-1 flex-col justify-end">
          {children}
        </div>
        <button
          type="button"
          onClick={onOpen}
          className={`ps-glimpse-rise ps-glimpse-rise-3 self-start rounded-full px-4 py-1.5 text-sm font-semibold backdrop-blur ${dark ? "border border-white/40 bg-white/15 hover:bg-white/25" : "border border-black/20 bg-black/5 hover:bg-black/10"}`}
        >
          {cta} →
        </button>
      </div>
    </div>
  );
}

function Bar({ pct, color = "#e3c173" }: { pct: number; color?: string }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-white/20">
      <span
        className="ps-glimpse-bar block h-full rounded-full"
        style={{
          width: `${Math.max(2, Math.min(100, pct))}%`,
          background: color,
        }}
      />
    </span>
  );
}

/* ---------- the page ---------- */

export function HomeView({
  lifeEntriesByCategory,
  books,
  habits,
  onNavigate,
  children,
}: {
  lifeEntriesByCategory: Record<LifeEntryCategory, LifeEntryRow[]>;
  books: BookRow[];
  habits: HabitWithStats[];
  onNavigate: (tab: PersonalSpaceTab) => void;
  /** Rendered after the agenda (section summary cards, "On this day"). */
  children?: ReactNode;
}) {
  const [today, setToday] = useState("");
  const [hello, setHello] = useState("Welcome back");
  // Dates and the greeting only on the client, so server and browser agree.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(todayIso());
    setHello(greeting());
  }, []);
  const t = today || "1970-01-01";

  const agenda = useMemo(
    () => buildAgenda(lifeEntriesByCategory, t),
    [lifeEntriesByCategory, t],
  );
  const groups = useMemo(
    () =>
      groupAgenda(agenda).map(
        ([g, l]) => [g, g === "later" ? l.slice(0, 8) : l] as const,
      ),
    [agenda],
  );

  const slides = useMemo(() => {
    const out: Array<{ key: string; node: ReactNode }> = [];
    const L = lifeEntriesByCategory;

    // 1. Next trip (or the dream destination at the top of the bucket list)
    const trips = L.travel ?? [];
    const upcoming = trips
      .filter((e) => ["upcoming", "ongoing"].includes(tripPhase(e, t)))
      .sort((a, b) => (a.start_date ?? "").localeCompare(b.start_date ?? ""));
    const bucket = trips.filter((e) => tripPhase(e, t) === "bucket");
    const trip = upcoming[0] ?? bucket[0];
    if (trip) {
      const phase = tripPhase(trip, t);
      const days = trip.start_date ? daysBetween(t, trip.start_date) : null;
      const nights = tripNights(trip.start_date, trip.end_date);
      const plan = splitTripNote(trip.note).plan;
      out.push({
        key: "trip",
        node: (
          <Slide
            eyebrow={
              phase === "bucket"
                ? "On the bucket list"
                : phase === "ongoing"
                  ? "You're travelling"
                  : "Next adventure"
            }
            title={trip.title}
            cta="Open Travel"
            onOpen={() => onNavigate("travel")}
            background={destinationGradient(trip.location ?? trip.title)}
            photo={trip.photo_url}
          >
            <div className="flex flex-wrap items-end gap-6">
              {days != null && days >= 0 && (
                <div>
                  <p className="mb-2 font-serif text-6xl font-semibold leading-none">
                    {days}
                  </p>
                  <p className="text-xs uppercase tracking-widest opacity-80">
                    {days === 1 ? "day to go" : "days to go"}
                  </p>
                </div>
              )}
              <div className="flex flex-col gap-1 text-sm opacity-90">
                {trip.location && <span>📍 {trip.location}</span>}
                {nights != null && (
                  <span>
                    🗓 {nights + 1} days · {nights} nights
                  </span>
                )}
                {plan && plan.days.length > 0 && (
                  <span>🧭 {plan.days.length}-day plan ready</span>
                )}
                {trip.cost != null && (
                  <span>💰 {shortRupees(trip.cost)} budget</span>
                )}
                {upcoming.length > 1 && (
                  <span className="opacity-75">
                    +{upcoming.length - 1} more trip
                    {upcoming.length > 2 ? "s" : ""} planned
                  </span>
                )}
              </div>
            </div>
          </Slide>
        ),
      });
    }

    // 2. The reading desk
    const reading = books.filter((b) => b.status === "reading");
    const year = t.slice(0, 4);
    const finishedThisYear = books.filter(
      (b) => String(readYear(b.finished_at)) === year,
    ).length;
    const shelf = (
      reading.length ? reading : books.filter((b) => b.status === "finished")
    ).slice(0, 7);
    if (shelf.length) {
      const lead = shelf[0];
      const pct =
        lead.current_page && lead.total_pages
          ? Math.round((lead.current_page / lead.total_pages) * 100)
          : null;
      out.push({
        key: "books",
        node: (
          <Slide
            eyebrow={
              reading.length ? "On the reading desk" : "Recently on the shelf"
            }
            title={lead.title}
            cta="Open the library"
            onOpen={() => onNavigate("books")}
            background="linear-gradient(135deg, #2a1709 0%, #4a2a14 45%, #6b3d1d 100%)"
          >
            <div className="flex items-end justify-between gap-6">
              <div className="flex max-w-xs flex-col gap-2 text-sm opacity-90">
                {lead.author && <span>by {lead.author}</span>}
                {pct != null && (
                  <>
                    <Bar pct={pct} />
                    <span className="text-xs opacity-80">
                      Page {lead.current_page} of {lead.total_pages} · {pct}%
                    </span>
                  </>
                )}
                <span className="text-xs opacity-80">
                  {finishedThisYear} finished in {year} · {books.length} in the
                  library
                </span>
              </div>
              <div
                className="ps-glimpse-shelf hidden items-end gap-[3px] sm:flex"
                aria-hidden="true"
              >
                {shelf.map((b, i) => {
                  const s = spineStyle(b);
                  return (
                    <span
                      key={b.id}
                      className="ps-glimpse-spine flex items-center justify-center rounded-[3px] px-1 [writing-mode:vertical-rl]"
                      style={{
                        background: s.color,
                        color: s.ink,
                        height: Math.round(s.height * 0.8),
                        width: s.width,
                        animationDelay: `${i * 70}ms`,
                      }}
                    >
                      <span className="truncate font-serif text-[10px] font-semibold">
                        {b.title}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </Slide>
        ),
      });
    }

    // 3. Latest journal post
    const posts = [...(L.life ?? [])].sort((a, b) =>
      (b.start_date ?? b.created_at).localeCompare(
        a.start_date ?? a.created_at,
      ),
    );
    const post = posts[0];
    if (post) {
      out.push({
        key: "journal",
        node: (
          <Slide
            eyebrow="Latest from the journal"
            title={post.title}
            cta="Read the journal"
            onOpen={() => onNavigate("life")}
            background="linear-gradient(135deg, #f6eedd 0%, #ead9b5 100%)"
            photo={post.photo_url}
            dark={Boolean(post.photo_url)}
          >
            <p className="max-w-xl font-serif text-base italic leading-relaxed opacity-90">
              {excerpt(post.note, 170) || "A new post."}
            </p>
            <p className="mt-2 text-xs opacity-75">
              {readingMinutes(post.note)} min read · {posts.length} post
              {posts.length === 1 ? "" : "s"}
            </p>
          </Slide>
        ),
      });
    }

    // 4. Habits today
    const active = habits.filter((h) => !h.habit.archived);
    if (active.length) {
      const done = active.filter((h) => h.stats.doneThisPeriod).length;
      const pct = Math.round((done / active.length) * 100);
      const best = [...active].sort(
        (a, b) => b.stats.currentStreak - a.stats.currentStreak,
      )[0];
      out.push({
        key: "habits",
        node: (
          <Slide
            eyebrow="Habits today"
            title={
              done === active.length
                ? "All habits done. Lovely."
                : `${done} of ${active.length} done`
            }
            cta="Open Habits"
            onOpen={() => onNavigate("habits")}
            background="linear-gradient(135deg, #0f3b2e 0%, #1f6b4f 60%, #3fa57a 100%)"
          >
            <div className="flex items-end gap-6">
              <svg
                viewBox="0 0 36 36"
                className="h-24 w-24 shrink-0 -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="18"
                  cy="18"
                  r="15.9"
                  fill="none"
                  stroke="rgb(255 255 255 / 0.2)"
                  strokeWidth="3.2"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15.9"
                  fill="none"
                  stroke="#e3c173"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeDasharray={`${pct} 100`}
                  className="ps-glimpse-ring"
                />
              </svg>
              <ul className="flex flex-wrap gap-1.5">
                {active.slice(0, 6).map((h) => (
                  <li
                    key={h.habit.id}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${h.stats.doneThisPeriod ? "bg-white text-[#0f3b2e]" : "border border-white/40 bg-white/10"}`}
                  >
                    {h.stats.doneThisPeriod ? "✓ " : ""}
                    {h.habit.name}
                    {h.stats.currentStreak > 1
                      ? ` · 🔥${h.stats.currentStreak}`
                      : ""}
                  </li>
                ))}
              </ul>
            </div>
            {best && best.stats.currentStreak > 1 && (
              <p className="mt-2 text-xs opacity-80">
                Longest streak going: {best.habit.name},{" "}
                {best.stats.currentStreak} in a row
              </p>
            )}
          </Slide>
        ),
      });
    }

    // 5. Dreams
    const dreams = (L.dream ?? []).map((d) => ({
      d,
      p: dreamProgress(parseDreamNote(d.note).milestones, d.done),
    }));
    if (dreams.length) {
      const top = dreams
        .filter((x) => x.p < 1)
        .sort((a, b) => b.p - a.p)
        .slice(0, 3);
      const achieved = dreams.filter((x) => x.p === 1).length;
      const lead = top[0]?.d ?? dreams[0].d;
      out.push({
        key: "dream",
        node: (
          <Slide
            eyebrow="Vision board"
            title={
              top.length
                ? `Working towards ${top.length === 1 ? "a dream" : `${top.length} dreams`}`
                : "Every dream achieved"
            }
            cta="Open Dreams"
            onOpen={() => onNavigate("dream")}
            background="linear-gradient(135deg, #1b1035 0%, #3d2470 55%, #7a5cc8 100%)"
            photo={lead.photo_url}
          >
            <ul className="flex max-w-md flex-col gap-2.5">
              {top.map(({ d, p }) => (
                <li key={d.id} className="text-sm">
                  <span className="flex justify-between gap-3">
                    <span className="truncate">{d.title}</span>
                    <span className="opacity-80">{Math.round(p * 100)}%</span>
                  </span>
                  <Bar pct={p * 100} color="#c9b6ff" />
                </li>
              ))}
            </ul>
            {achieved > 0 && (
              <p className="mt-2 text-xs opacity-80">
                ✨ {achieved} achieved so far
              </p>
            )}
          </Slide>
        ),
      });
    }

    // 6. Money goals
    const goals = (L.financial_plan ?? []).filter((g) => (g.cost ?? 0) > 0);
    if (goals.length) {
      const target = goals.reduce((s, g) => s + (g.cost ?? 0), 0);
      const saved = goals.reduce(
        (s, g) => s + Math.min(g.price ?? 0, g.cost ?? 0),
        0,
      );
      const pct = target ? Math.round((saved / target) * 100) : 0;
      out.push({
        key: "money",
        node: (
          <Slide
            eyebrow="Financial plan"
            title={`${pct}% funded across ${goals.length} goal${goals.length === 1 ? "" : "s"}`}
            cta="Open Financial Plan"
            onOpen={() => onNavigate("financial_plan")}
            background="linear-gradient(135deg, #0b2a1f 0%, #145a3c 55%, #2f8a5b 100%)"
          >
            <div className="flex flex-wrap items-end gap-8">
              <div>
                <p className="font-serif text-4xl font-semibold leading-none">
                  {shortRupees(saved)}
                </p>
                <p className="mt-1 text-xs uppercase tracking-widest opacity-80">
                  saved of {shortRupees(target)}
                </p>
              </div>
              <ul className="flex min-w-[220px] max-w-sm flex-1 flex-col gap-2">
                {goals.slice(0, 3).map((g) => {
                  const p = g.cost ? ((g.price ?? 0) / g.cost) * 100 : 0;
                  return (
                    <li key={g.id} className="text-sm">
                      <span className="flex justify-between gap-3">
                        <span className="truncate">{g.title}</span>
                        <span className="opacity-80">
                          {Math.round(Math.min(100, p))}%
                        </span>
                      </span>
                      <Bar pct={p} color="#8fe3b5" />
                    </li>
                  );
                })}
              </ul>
            </div>
          </Slide>
        ),
      });
    }

    // 7-9. Wishlist, next actions, experiences: list slides
    const listSlide = (
      key: LifeEntryCategory,
      tab: PersonalSpaceTab,
      eyebrow: string,
      title: (n: number) => string,
      background: string,
      cta: string,
      right?: (e: LifeEntryRow) => string | null,
    ) => {
      const open = (L[key] ?? []).filter((e) => !e.done);
      if (!open.length) return;
      const withPhoto = open.find((e) => e.photo_url);
      out.push({
        key,
        node: (
          <Slide
            eyebrow={eyebrow}
            title={title(open.length)}
            cta={cta}
            onOpen={() => onNavigate(tab)}
            background={background}
            photo={withPhoto?.photo_url}
          >
            <ul className="grid max-w-2xl grid-cols-1 gap-1.5 sm:grid-cols-2">
              {open.slice(0, 6).map((e) => (
                <li
                  key={e.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/12 px-3 py-1.5 text-sm backdrop-blur"
                >
                  <span className="truncate">{e.title}</span>
                  {right?.(e) && (
                    <span className="shrink-0 text-xs opacity-80">
                      {right(e)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Slide>
        ),
      });
    };
    listSlide(
      "next_action",
      "next_action",
      "Next actions",
      (n) => `${n} thing${n === 1 ? "" : "s"} to move forward`,
      "linear-gradient(135deg, #3a2a08 0%, #7a5a14 55%, #b8892c 100%)",
      "Open Next Actions",
      (e) =>
        e.target_date ? relativeDays(daysBetween(t, e.target_date)) : null,
    );
    listSlide(
      "wishlist",
      "wishlist",
      "Wishlist",
      (n) => `${n} thing${n === 1 ? "" : "s"} you'd love to have`,
      "linear-gradient(135deg, #3a0f24 0%, #7a2a4f 55%, #b5527a 100%)",
      "Open Wishlist",
      (e) =>
        e.price != null
          ? shortRupees(e.price)
          : e.cost != null
            ? shortRupees(e.cost)
            : null,
    );
    listSlide(
      "things_to_experience",
      "things_to_experience",
      "Things to experience",
      (n) => `${n} experience${n === 1 ? "" : "s"} waiting`,
      "linear-gradient(135deg, #3a1a08 0%, #8a3f14 55%, #c46a2b 100%)",
      "Open Things to Experience",
      (e) => e.location,
    );
    return out;
  }, [lifeEntriesByCategory, books, habits, t, onNavigate]);

  const dateLine = today
    ? new Date(`${today}T00:00:00`).toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const soon = agenda.filter((a) => a.days >= 0 && a.days <= 7).length;
  const overdue = agenda.filter((a) => a.days < 0).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted">
            {dateLine}
          </p>
          <h2 className="mt-1 font-serif text-4xl font-semibold">{hello}.</h2>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-border-strong bg-panel px-3 py-1.5">
            🗓 <b>{soon}</b> this week
          </span>
          {overdue > 0 && (
            <span className="rounded-full border border-neg/40 bg-panel px-3 py-1.5 text-neg">
              ⚠ <b>{overdue}</b> overdue
            </span>
          )}
          <span className="rounded-full border border-border-strong bg-panel px-3 py-1.5">
            📌 <b>{agenda.length}</b> dated plans
          </span>
        </div>
      </div>

      {slides.length > 0 ? (
        <Carousel label="A glimpse of every section" autoplayMs={6000}>
          {slides.map((s) => (
            <div key={s.key} className="h-full">
              {s.node}
            </div>
          ))}
        </Carousel>
      ) : (
        <div className="rounded-2xl border border-dashed border-border bg-panel/60 px-6 py-12 text-center">
          <p className="font-serif text-2xl">Your space is waiting.</p>
          <p className="mt-1 text-sm text-muted">
            Plan a trip, add a book or start a habit, and it shows up here.
          </p>
        </div>
      )}

      <section className="rounded-2xl border border-border bg-panel p-5">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h3 className="font-serif text-2xl font-semibold">Coming up</h3>
          <span className="text-xs text-muted">
            Everything with a date, soonest first
          </span>
        </div>
        {groups.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing dated yet. Give a trip its dates, or a goal or next action a
            target date, and it lines up here.
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            {groups.map(([g, items]) => (
              <div key={g}>
                <h4
                  className={`mb-2 text-[11px] font-semibold uppercase tracking-[0.22em] ${g === "overdue" ? "text-neg" : g === "today" ? "text-gold-light" : "text-muted"}`}
                >
                  {AGENDA_GROUP_LABELS[g]}
                </h4>
                <ol className="relative ml-6 border-l border-border-strong">
                  {items.map((item, i) => (
                    <AgendaRow
                      key={item.id}
                      item={item}
                      index={i}
                      onOpen={() =>
                        onNavigate(item.category as PersonalSpaceTab)
                      }
                    />
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </section>

      {children}
    </div>
  );
}

function AgendaRow({
  item,
  index,
  onOpen,
}: {
  item: AgendaItem;
  index: number;
  onOpen: () => void;
}) {
  const meta = CATEGORY_META[item.category];
  const d = fmtDay(item.date);
  const tone =
    item.days < 0 ? "text-neg" : item.days <= 7 ? "text-warn" : "text-pos";
  return (
    <li
      className="ps-agenda-row relative mb-2 pl-5 last:mb-0"
      style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}
    >
      <span
        aria-hidden="true"
        className="absolute -left-[13px] top-3 flex h-6 w-6 items-center justify-center rounded-full text-[11px] text-white shadow"
        style={{ background: meta.tone }}
      >
        {meta.icon}
      </span>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-4 rounded-xl px-3 py-2 text-left transition-colors hover:bg-panel-alt"
      >
        <span className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-border bg-bg py-1 leading-none">
          <span className="text-[10px] uppercase text-muted">{d.month}</span>
          <span className="font-serif text-xl font-semibold">{d.day}</span>
          <span className="text-[10px] text-muted">{d.weekday}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.title}</span>
          <span className="block truncate text-xs text-muted">
            {meta.label} · {item.what}
            {item.sub ? ` · ${item.sub}` : ""}
          </span>
        </span>
        <span className={`shrink-0 text-xs font-semibold ${tone}`}>
          {relativeDays(item.days)}
        </span>
      </button>
    </li>
  );
}
