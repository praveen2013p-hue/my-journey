"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { HabitFrequency } from "@/lib/db/schema-types";
import type { HabitWithStats } from "@/lib/personal-space-data";
import { periodKeyFor } from "@/lib/habit-stats";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The last `count` period keys ending at (and including) today, oldest first - for the clickable strip. */
function recentPeriodKeys(frequency: HabitFrequency, count: number): string[] {
  const step = frequency === "daily" ? 1 : 7;
  const today = todayIso();
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i * step);
    out.push(periodKeyFor(d.toISOString().slice(0, 10), frequency));
  }
  return [...new Set(out)];
}

function periodCellLabel(key: string, frequency: HabitFrequency): string {
  const d = new Date(`${key}T00:00:00Z`);
  if (frequency === "daily") return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
  return `Week of ${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

function AddHabitForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const frequency = String(data.get("frequency") ?? "daily");

    if (!name) {
      setError("Name this habit.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/habits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, frequency }),
      });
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
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-2.5 rounded-xl border border-border bg-panel p-4"
    >
      <label className="text-xs text-muted">
        Habit
        <input
          type="text"
          name="name"
          required
          autoFocus
          placeholder="e.g. Read 20 minutes"
          className="mt-1 block min-h-[40px] w-56 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Frequency
        <select
          name="frequency"
          defaultValue="daily"
          className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
        </select>
      </label>
      <button
        type="submit"
        disabled={submitting}
        className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
      >
        {submitting ? "Saving…" : "Save"}
      </button>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}

function HabitCard({ item }: { item: HabitWithStats }) {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const { habit, stats, recentCompletedPeriods } = item;
  const completed = new Set(recentCompletedPeriods);
  const cells = recentPeriodKeys(habit.frequency, habit.frequency === "daily" ? 7 : 6);

  async function toggle(periodKey: string) {
    setBusyKey(periodKey);
    try {
      if (completed.has(periodKey)) {
        await fetch(`/api/habits/${habit.id}/completions?period_key=${periodKey}`, { method: "DELETE" });
      } else {
        await fetch(`/api/habits/${habit.id}/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ period_key: periodKey }),
        });
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleArchive() {
    if (!confirm(`Archive "${habit.name}"? Its history is kept, but it won't show here anymore.`)) return;
    await fetch(`/api/habits/${habit.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-base font-semibold">{habit.name}</h3>
          <Chip variant="neutral">{habit.frequency === "daily" ? "Daily" : "Weekly"}</Chip>
        </div>
        <button
          type="button"
          onClick={handleArchive}
          className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
        >
          Archive
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className={stats.currentStreak > 0 ? "font-semibold text-pos" : "text-muted"}>
          {stats.currentStreak > 0 ? `🔥 ${stats.currentStreak} streak` : "No current streak"}
        </span>
        <span className="text-xs text-muted">Best: {stats.bestStreak}</span>
        <span className="text-xs text-muted">
          {stats.completionRatePct !== null ? `${Math.round(stats.completionRatePct)}% kept` : "—"}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {cells.map((key) => {
          const done = completed.has(key);
          const isCurrent = key === stats.currentPeriodKey;
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key)}
              disabled={busyKey === key}
              title={`${periodCellLabel(key, habit.frequency)}${done ? " - kept" : ""}`}
              aria-label={`${periodCellLabel(key, habit.frequency)}, ${done ? "kept" : "not kept"}`}
              className={`flex h-8 w-8 items-center justify-center rounded-md border text-xs font-medium transition-colors duration-150 ${
                done
                  ? "border-gold bg-gold text-bg"
                  : isCurrent
                    ? "border-gold-border bg-gold-wash text-muted"
                    : "border-border-strong bg-field text-muted hover:border-border"
              }`}
            >
              {done ? "✓" : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function HabitsView({ habits }: { habits: HabitWithStats[] }) {
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-xl font-semibold">Habits</h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="flex min-h-[40px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
        >
          + Add habit
        </button>
      </div>

      {adding && <AddHabitForm onDone={() => setAdding(false)} />}

      {habits.length === 0 && !adding ? (
        <EmptyState>No habits yet. Add one above and start checking it off.</EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {habits.map((item) => (
            <HabitCard key={item.habit.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
