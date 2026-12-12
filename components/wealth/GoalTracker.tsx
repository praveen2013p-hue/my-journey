"use client";

import { useEffect, useMemo, useState } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { addMonths, monthsToTarget, requiredMonthlySip } from "@/lib/wealth-insights";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MILESTONES = [1e7, 5e7, 1e8, 2.5e8, 5e8, 1e9];

function ym(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

interface Saved {
  target: number;
  year: number;
  rate: number;
  /** Your own monthly SIP, when you'd rather plan with a different figure than the one on record. */
  sip?: number | null;
}

/**
 * "When do I reach my goal?" - the goal ring, the projected date at the
 * current pace, what it takes to get there by a chosen year, and the
 * crore milestones along the way. Goal, year and assumed return are kept
 * in this browser per tracker, so each family member can have their own.
 */
export function GoalTracker({
  storageKey,
  current,
  monthly: actualMonthly,
  latestMonth,
  xirrPct,
  defaultTarget,
  title = "Goal tracker",
}: {
  storageKey: string;
  current: number;
  monthly: number;
  /** yyyy-mm-01 of the latest entry */
  latestMonth: string;
  xirrPct: number | null;
  defaultTarget: number;
  title?: string;
}) {
  const thisYear = Number(latestMonth.slice(0, 4));
  const suggestedRate = Math.round(Math.min(14, Math.max(8, xirrPct ?? 12)) * 2) / 2;
  const [s, setS] = useState<Saved>({ target: defaultTarget, year: thisYear + 15, rate: suggestedRate });

  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw && typeof raw.target === "number") setS((cur) => ({ ...cur, ...raw }));
    } catch {
      // keep defaults
    }
  }, [storageKey]);

  function update(patch: Partial<Saved>) {
    setS((cur) => {
      const next = { ...cur, ...patch };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // private window: works for this visit only
      }
      return next;
    });
  }

  const monthly = s.sip != null && s.sip >= 0 ? s.sip : actualMonthly;
  const usingOwnSip = s.sip != null && s.sip !== actualMonthly;
  const pct = Math.min(100, (current / s.target) * 100);
  const months = useMemo(() => monthsToTarget(current, monthly, s.rate, s.target), [current, monthly, s.rate, s.target]);
  const reach = months != null ? addMonths(latestMonth, months) : null;
  const monthsToYear = Math.max(1, (s.year - thisYear) * 12 + (12 - Number(latestMonth.slice(5, 7))));
  const needed = requiredMonthlySip(s.target, current, s.rate, monthsToYear);
  const onTrack = monthly >= needed;
  const milestones = MILESTONES.filter((m) => m <= s.target).map((m) => {
    const mm = monthsToTarget(current, monthly, s.rate, m);
    return { m, done: current >= m, when: mm != null ? addMonths(latestMonth, mm) : null };
  });

  const R = 54;
  const C = 2 * Math.PI * R;

  return (
    <section className="mj-wealth-card relative overflow-hidden rounded-2xl border p-5 sm:p-6" aria-label={title}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">{title}</h2>
        <span className="text-xs text-muted">
          Assumes {s.rate}% a year and a ₹{Math.round(monthly).toLocaleString("en-IN")}/mo SIP
          {usingOwnSip ? " (your figure)" : " (your latest SIP)"}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex items-center gap-5">
          <svg viewBox="0 0 128 128" className="h-36 w-36 shrink-0 -rotate-90" role="img" aria-label={`${pct.toFixed(1)}% of goal`}>
            <circle cx="64" cy="64" r={R} fill="none" stroke="var(--color-border)" strokeWidth="10" />
            <circle
              cx="64"
              cy="64"
              r={R}
              fill="none"
              stroke="url(#mj-goal-grad)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * C} ${C}`}
              className="mj-goal-ring"
            />
            <defs>
              <linearGradient id="mj-goal-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f1d898" />
                <stop offset="100%" stopColor="#c9a24a" />
              </linearGradient>
            </defs>
          </svg>
          <div className="lg:hidden xl:block">
            <p className="font-serif text-4xl font-semibold leading-none">{pct < 10 ? pct.toFixed(1) : Math.round(pct)}%</p>
            <p className="mt-1 text-xs text-muted">
              of {compactInr(s.target)}
              <br />
              {compactInr(current)} so far
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-center gap-3">
          <div>
            <p className="text-xs text-muted">At your current pace you reach {compactInr(s.target)} in</p>
            <p className="font-serif text-3xl font-semibold">
              {reach ? ym(reach) : "80+ years"}
              {months != null && months > 0 && (
                <span className="ml-2 text-sm font-normal text-muted">
                  ({Math.floor(months / 12)}y {months % 12}m)
                </span>
              )}
            </p>
          </div>
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-sm ${onTrack ? "border-pos-border bg-pos-wash" : "border-warn-border bg-warn-wash"}`}
          >
            {onTrack ? "🟢" : "🟡"} To reach it by <b>{s.year}</b> you need{" "}
            <b className="tabular-nums">₹{Math.round(needed).toLocaleString("en-IN")}/mo</b>
            {onTrack ? ", and you're already putting in more." : `, ₹${Math.round(needed - monthly).toLocaleString("en-IN")}/mo more than now.`}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-muted sm:grid-cols-4">
            <label>
              Monthly SIP (₹)
              <input
                type="number"
                min={0}
                step={1000}
                value={Math.round(monthly)}
                onChange={(e) => Number(e.target.value) >= 0 && update({ sip: Number(e.target.value) })}
                className="mt-0.5 block min-h-[36px] w-full rounded-lg border border-border-strong bg-field px-2 text-sm text-text"
              />
              {usingOwnSip && (
                <button type="button" onClick={() => update({ sip: null })} className="mt-0.5 text-[11px] text-gold-light hover:underline">
                  Use actual ₹{Math.round(actualMonthly).toLocaleString("en-IN")}
                </button>
              )}
            </label>
            <label>
              Goal (₹ Cr)
              <input
                type="number"
                min={0.1}
                step={0.5}
                value={s.target / 1e7}
                onChange={(e) => Number(e.target.value) > 0 && update({ target: Number(e.target.value) * 1e7 })}
                className="mt-0.5 block min-h-[36px] w-full rounded-lg border border-border-strong bg-field px-2 text-sm text-text"
              />
            </label>
            <label>
              By year
              <input
                type="number"
                min={thisYear + 1}
                max={thisYear + 60}
                value={s.year}
                onChange={(e) => Number(e.target.value) > thisYear && update({ year: Number(e.target.value) })}
                className="mt-0.5 block min-h-[36px] w-full rounded-lg border border-border-strong bg-field px-2 text-sm text-text"
              />
            </label>
            <label>
              Return %/yr
              <input
                type="number"
                min={1}
                max={30}
                step={0.5}
                value={s.rate}
                onChange={(e) => Number(e.target.value) > 0 && update({ rate: Number(e.target.value) })}
                className="mt-0.5 block min-h-[36px] w-full rounded-lg border border-border-strong bg-field px-2 text-sm text-text"
              />
            </label>
          </div>
        </div>

        <ol className="relative flex flex-col justify-center gap-2 border-l border-border-strong pl-5">
          {milestones.map(({ m, done, when }) => (
            <li key={m} className="relative text-sm">
              <span
                className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 ${done ? "border-gold bg-gold" : "border-border-strong bg-panel"}`}
                aria-hidden="true"
              />
              <span className={`font-semibold ${done ? "text-gold-light" : ""}`}>{compactInr(m)}</span>
              <span className="ml-2 text-xs text-muted">{done ? "reached ✓" : when ? `≈ ${ym(when)}` : "beyond 80 years"}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
