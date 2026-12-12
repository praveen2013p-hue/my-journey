"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HabitFrequency } from "@/lib/db/schema-types";
import type { HabitWithStats } from "@/lib/personal-space-data";
import { periodKeyFor } from "@/lib/habit-stats";
import { addDaysIso } from "@/lib/personal-space/dates";
import { buildHeatmap, weekdayRates } from "@/lib/personal-space/habit-heatmap";
import { undoableDelete } from "@/lib/toast";

/*
 * Habits, styled after the best habit trackers: a "today" ring, one-tap
 * check-offs with optimistic updates, streak flames, a year heatmap per
 * habit and across all habits. Same habits / habit_completions tables.
 */

const HABIT_COLORS = ["#3dbe7a", "#e3c173", "#5aa9e6", "#f28482", "#b388eb", "#f6bd60", "#4ecdc4", "#ff8c42"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

function colorFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return HABIT_COLORS[h % HABIT_COLORS.length];
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function Ring({ pct, size = 128, stroke = 12, color = "var(--color-gold)", children }: {
  pct: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-chip-neutral)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, pct)))}
          style={{ transition: "stroke-dashoffset 0.6s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

function Heatmap({ keys, today, weeks, frequency, color, onToggle }: {
  keys: Set<string>;
  today: string;
  weeks: number;
  frequency: HabitFrequency;
  color: string;
  onToggle?: (date: string) => void;
}) {
  const cols = buildHeatmap(keys, today, weeks, frequency);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);
  const months: Array<{ col: number; label: string }> = [];
  cols.forEach((col, i) => {
    const first = col[0].date;
    if (i === 0 || first.slice(5, 7) !== cols[i - 1][0].date.slice(5, 7)) {
      months.push({ col: i, label: new Date(`${first}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" }) });
    }
  });
  return (
    <div ref={scrollRef} className="overflow-x-auto pb-1">
      <div className="relative ml-5 h-4 text-[11px] text-muted" style={{ width: weeks * 14 }}>
        {months.map((m) => (
          <span key={m.col} className="absolute" style={{ left: m.col * 14 }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="flex gap-1.5">
        <div className="grid grid-rows-7 gap-[3px] text-[11px] leading-[11px] text-muted">
          {WEEKDAYS.map((d, i) => (
            <span key={i}>{i % 2 === 0 ? d : ""}</span>
          ))}
        </div>
        <div className="ps-heat">
          {cols.flat().map((cell) => {
            const label = new Date(`${cell.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
            const clickable = onToggle && cell.level >= 0 && frequency === "daily";
            return (
              <span
                key={cell.date}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                title={`${label}${cell.level === 1 ? " · kept" : cell.level === 0 ? "" : ""}`}
                onClick={clickable ? () => onToggle(cell.date) : undefined}
                onKeyDown={clickable ? (e) => e.key === "Enter" && onToggle(cell.date) : undefined}
                className={clickable ? "cursor-pointer hover:outline hover:outline-1 hover:outline-text/40" : undefined}
                style={{
                  background: cell.level === 1 ? color : cell.level === 0 ? "var(--color-chip-neutral)" : "transparent",
                  outline: cell.date === today ? "1.5px solid var(--color-text)" : undefined,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** All habits on one map: shade = share of daily habits kept that day. */
function OverallHeatmap({ habits, done, today }: { habits: HabitWithStats[]; done: Map<string, Set<string>>; today: string }) {
  const daily = habits.filter((h) => h.habit.frequency === "daily");
  const weeks = 26;
  const cols = buildHeatmap([], today, weeks, "daily");
  if (daily.length === 0) return null;
  return (
    <section className="rounded-2xl border border-border bg-panel p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-xl font-semibold">Last 6 months</h3>
        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          Less
          {[0.12, 0.35, 0.6, 0.85, 1].map((o) => (
            <span key={o} className="h-[11px] w-[11px] rounded-[2.5px]" style={{ background: o === 0.12 ? "var(--color-chip-neutral)" : `rgba(61,190,122,${o})` }} />
          ))}
          More
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="ps-heat">
          {cols.flat().map((cell) => {
            const n = cell.level < 0 ? 0 : daily.filter((h) => done.get(h.habit.id)?.has(cell.date)).length;
            const share = n / daily.length;
            return (
              <span
                key={cell.date}
                title={`${cell.date}: ${n}/${daily.length} habits`}
                style={{
                  background: cell.level < 0 ? "transparent" : share === 0 ? "var(--color-chip-neutral)" : `rgba(61,190,122,${0.25 + share * 0.75})`,
                }}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

function AddHabitForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<HabitFrequency>("daily");
  const formRef = useRef<HTMLFormElement>(null);
  const ideas = ["Read 20 minutes", "Walk 8,000 steps", "Meditate", "No sugar", "Journal", "Review trades"];

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name) {
      setError("Name this habit.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/habits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, frequency }) });
      if (!res.ok) throw new Error("Couldn't save.");
      formRef.current?.reset();
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="mj-fade-in flex flex-col gap-3 rounded-2xl border border-border bg-panel p-5">
      <h3 className="font-serif text-xl font-semibold">Start a new habit</h3>
      <div className="flex flex-wrap items-end gap-2.5">
        <input
          type="text"
          name="name"
          required
          autoFocus
          placeholder="What will you do?"
          className="min-h-[44px] flex-1 rounded-xl border border-border-strong bg-field px-3.5 text-base text-text"
        />
        <div className="flex rounded-xl border border-border-strong bg-field p-1">
          {(["daily", "weekly"] as HabitFrequency[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFrequency(f)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${frequency === f ? "bg-gold text-bg" : "text-muted"}`}
            >
              {f === "daily" ? "Every day" : "Once a week"}
            </button>
          ))}
        </div>
        <button type="submit" disabled={submitting} className="min-h-[44px] rounded-xl border border-gold bg-gold px-5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
          {submitting ? "Saving…" : "Add habit"}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ideas.map((idea) => (
          <button
            key={idea}
            type="button"
            onClick={() => {
              const input = formRef.current?.elements.namedItem("name") as HTMLInputElement | null;
              if (input) input.value = idea;
            }}
            className="rounded-full border border-border-strong px-2.5 py-1 text-xs text-muted hover:text-text"
          >
            {idea}
          </button>
        ))}
      </div>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}

function HabitRowCard({ item, keys, today, selected, onSelect, onToggle }: {
  item: HabitWithStats;
  keys: Set<string>;
  today: string;
  selected: boolean;
  onSelect: () => void;
  onToggle: (periodKey: string) => void;
}) {
  const { habit, stats } = item;
  const color = colorFor(habit.id);
  const current = periodKeyFor(today, habit.frequency);
  const doneNow = keys.has(current);
  const step = habit.frequency === "daily" ? 1 : 7;
  const strip = Array.from({ length: 7 }, (_, i) => periodKeyFor(addDaysIso(today, -(6 - i) * step), habit.frequency));
  const [pop, setPop] = useState(false);

  // Streak shown live from local state so a check-off reflects immediately.
  let streak = 0;
  let cursor = doneNow ? current : periodKeyFor(addDaysIso(current, -step), habit.frequency);
  while (keys.has(cursor)) {
    streak++;
    cursor = periodKeyFor(addDaysIso(cursor, -step), habit.frequency);
  }

  return (
    <div
      className={`flex items-center gap-4 rounded-2xl border bg-panel p-4 transition-colors ${selected ? "border-gold-border" : "border-border hover:border-border-strong"}`}
    >
      <button
        type="button"
        onClick={() => {
          onToggle(current);
          setPop(true);
        }}
        onAnimationEnd={() => setPop(false)}
        aria-label={`${habit.name}: ${doneNow ? "done" : "not done"} ${habit.frequency === "daily" ? "today" : "this week"}`}
        aria-pressed={doneNow}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-xl font-bold transition-colors ${pop ? "ps-check-pop" : ""}`}
        style={{ borderColor: color, background: doneNow ? color : "transparent", color: doneNow ? "#111" : color }}
      >
        {doneNow ? "✓" : ""}
      </button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <p className={`truncate text-base font-semibold ${doneNow ? "text-muted line-through decoration-1" : ""}`}>{habit.name}</p>
        <p className="mt-0.5 text-xs text-muted">
          {habit.frequency === "daily" ? "Every day" : "Weekly"} · {stats.completionRatePct !== null ? `${Math.round(stats.completionRatePct)}% kept` : "new"} · best {stats.bestStreak}
        </p>
      </button>
      <div className="hidden gap-1 sm:flex" aria-hidden="true">
        {strip.map((k) => (
          <span key={k} className="h-2.5 w-2.5 rounded-full" style={{ background: keys.has(k) ? color : "var(--color-chip-neutral)" }} />
        ))}
      </div>
      <div className={`w-14 shrink-0 text-right ${streak > 0 ? "" : "opacity-40"}`}>
        <p className="text-lg font-bold leading-none">🔥{streak}</p>
        <p className="mt-0.5 text-[11px] text-muted">{habit.frequency === "daily" ? "days" : "weeks"}</p>
      </div>
    </div>
  );
}

function HabitDetail({ item, keys, today, onToggle, onClose }: {
  item: HabitWithStats;
  keys: Set<string>;
  today: string;
  onToggle: (key: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const { habit, stats } = item;
  const color = colorFor(habit.id);
  const rates = habit.frequency === "daily" ? weekdayRates(keys, addDaysIso(today, -89), today) : null;
  const total = [...keys].length;

  async function archive() {
    if (!(await undoableDelete(`Archiving "${habit.name}". History is kept`))) return;
    await fetch(`/api/habits/${habit.id}`, { method: "DELETE" });
    router.refresh();
    onClose();
  }

  return (
    <section className="mj-fade-in flex min-w-0 flex-col gap-5 rounded-2xl border border-border bg-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em]" style={{ color }}>
            {habit.frequency === "daily" ? "Daily habit" : "Weekly habit"}
          </p>
          <h3 className="font-serif text-3xl font-semibold">{habit.name}</h3>
        </div>
        <button type="button" onClick={onClose} className="rounded-full border border-border-strong px-3 py-1 text-xs text-muted hover:text-text">
          Close
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          ["Current streak", `🔥 ${stats.currentStreak}`],
          ["Best streak", `🏆 ${stats.bestStreak}`],
          [habit.frequency === "daily" ? "Last 30 days" : "Last 4 weeks", stats.completionRatePct !== null ? `${Math.round(stats.completionRatePct)}%` : "—"],
          ["Check-ins (1y)", String(total)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-panel-alt px-3 py-2.5">
            <p className="text-[11px] uppercase tracking-wider text-muted">{k}</p>
            <p className="mt-0.5 text-xl font-bold">{v}</p>
          </div>
        ))}
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted">
          Past year {habit.frequency === "daily" && <span className="font-normal normal-case tracking-normal">· tap a day to fix it</span>}
        </p>
        <Heatmap keys={keys} today={today} weeks={53} frequency={habit.frequency} color={color} onToggle={(d) => onToggle(d)} />
      </div>
      {rates && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted">Best days (last 90 days)</p>
          <div className="flex h-24 items-end gap-2">
            {rates.map((r, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className="w-full rounded-t-md" style={{ height: `${Math.max(4, r * 80)}px`, background: color, opacity: 0.35 + r * 0.65 }} title={`${Math.round(r * 100)}%`} />
                <span className="text-[11px] text-muted">{WEEKDAYS[i]}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="border-t border-border pt-3">
        <button type="button" onClick={archive} className="rounded-lg border border-border-strong px-3 py-1.5 text-xs font-medium text-neg hover:bg-panel-alt">
          Archive habit
        </button>
      </div>
    </section>
  );
}

export function HabitsView({ habits }: { habits: HabitWithStats[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [today, setToday] = useState(() => todayIso());

  // Local, optimistic copy of each habit's completions, re-synced whenever
  // the server data changes (router.refresh after a toggle).
  const fromServer = useMemo(() => new Map(habits.map((h) => [h.habit.id, new Set(h.recentCompletedPeriods)])), [habits]);
  const [done, setDone] = useState(fromServer);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDone(fromServer), [fromServer]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setToday(todayIso()), []);

  async function toggle(habitId: string, key: string) {
    const had = done.get(habitId)?.has(key) ?? false;
    setDone((cur) => {
      const next = new Map(cur);
      const set = new Set(next.get(habitId) ?? []);
      if (had) set.delete(key);
      else set.add(key);
      next.set(habitId, set);
      return next;
    });
    try {
      const res = had
        ? await fetch(`/api/habits/${habitId}/completions?period_key=${key}`, { method: "DELETE" })
        : await fetch(`/api/habits/${habitId}/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ period_key: key }) });
      if (!res.ok) throw new Error();
    } finally {
      router.refresh();
    }
  }

  const dueNow = habits.map((h) => ({ h, key: periodKeyFor(today, h.habit.frequency) }));
  const doneCount = dueNow.filter(({ h, key }) => done.get(h.habit.id)?.has(key)).length;
  const pct = habits.length ? doneCount / habits.length : 0;
  const bestActive = habits.reduce((m, h) => Math.max(m, h.stats.currentStreak), 0);
  const bestEver = habits.reduce((m, h) => Math.max(m, h.stats.bestStreak), 0);
  const avgRate = habits.length ? habits.reduce((s, h) => s + (h.stats.completionRatePct ?? 0), 0) / habits.length : 0;
  const selected = habits.find((h) => h.habit.id === selectedId) ?? null;

  const greeting =
    habits.length === 0
      ? "Small steps, every day."
      : doneCount === habits.length
        ? "Everything done. That's a perfect day."
        : doneCount === 0
          ? "A fresh day. Start with the easiest one."
          : `${habits.length - doneCount} to go. Keep the chain alive.`;

  return (
    <div className="flex flex-col gap-5">
      <header className="grid grid-cols-1 gap-5 rounded-2xl border border-border bg-panel p-6 md:grid-cols-[auto_1fr] md:items-center">
        <Ring pct={pct} color="var(--color-pos)">
          <span className="text-3xl font-bold">
            {doneCount}
            <span className="text-base text-muted">/{habits.length}</span>
          </span>
          <span className="text-[11px] uppercase tracking-wider text-muted">today</span>
        </Ring>
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted">
              {new Date(`${today}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
            </p>
            <h2 className="font-serif text-3xl font-semibold">{greeting}</h2>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {[
              ["🔥", bestActive, "longest active streak"],
              ["🏆", bestEver, "best ever"],
              ["📈", `${Math.round(avgRate)}%`, "consistency (30d)"],
            ].map(([icon, v, label]) => (
              <div key={label as string} className="rounded-xl bg-panel-alt px-3.5 py-2">
                <span className="text-lg font-bold">
                  {icon} {v}
                </span>
                <span className="ml-1.5 text-xs text-muted">{label}</span>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              className="ml-auto min-h-[42px] rounded-xl border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover"
            >
              + New habit
            </button>
          </div>
        </div>
      </header>

      {adding && <AddHabitForm onDone={() => setAdding(false)} />}

      {habits.length === 0 && !adding ? (
        <div className="rounded-2xl border border-dashed border-border bg-panel/60 px-6 py-12 text-center">
          <p className="font-serif text-2xl">No habits yet.</p>
          <p className="mt-1 text-sm text-muted">Pick one small thing and do it today.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2.5">
            {habits.map((item) => (
              <HabitRowCard
                key={item.habit.id}
                item={item}
                keys={done.get(item.habit.id) ?? new Set()}
                today={today}
                selected={item.habit.id === selectedId}
                onSelect={() => setSelectedId((cur) => (cur === item.habit.id ? null : item.habit.id))}
                onToggle={(k) => toggle(item.habit.id, k)}
              />
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            {selected ? (
              <HabitDetail
                item={selected}
                keys={done.get(selected.habit.id) ?? new Set()}
                today={today}
                onToggle={(k) => toggle(selected.habit.id, k)}
                onClose={() => setSelectedId(null)}
              />
            ) : (
              <OverallHeatmap habits={habits} done={done} today={today} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
