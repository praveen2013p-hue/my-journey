"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import type { GoalView, McProfile } from "@/lib/money-tools/data";
import { toast, undoableDelete } from "@/lib/toast";
import { BTN_GHOST, BTN_GOLD, CARD, EYEBROW, FIELD, LABEL, inr, ymLabel, dateLabel } from "./ui";

const STATUS = {
  reached: { dot: "🟢", text: "Goal reached", cls: "border-pos-border bg-pos-wash" },
  ahead: { dot: "🟢", text: "Ahead of plan", cls: "border-pos-border bg-pos-wash" },
  on_track: { dot: "🟢", text: "On track", cls: "border-pos-border bg-pos-wash" },
  behind: { dot: "🟡", text: "Needs a bigger SIP", cls: "border-warn-border bg-warn-wash" },
  no_date: { dot: "⚪", text: "No deadline set", cls: "border-border bg-panel-alt" },
} as const;

function Ring({ pct }: { pct: number }) {
  const R = 38;
  const C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 96 96" className="h-24 w-24 shrink-0 -rotate-90" role="img" aria-label={`${pct.toFixed(0)}% done`}>
      <circle cx="48" cy="48" r={R} fill="none" stroke="var(--color-border)" strokeWidth="9" />
      <circle cx="48" cy="48" r={R} fill="none" stroke="var(--color-gold)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} />
    </svg>
  );
}

export function GoalsPanel({ goals, profiles, available, today }: { goals: GoalView[]; profiles: McProfile[]; available: boolean; today: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const res = await fetch("/api/money-goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: f.get("name"),
        emoji: f.get("emoji"),
        target_amount: Number(f.get("target")) * 1e5,
        target_date: f.get("date") || null,
        expected_return: Number(f.get("rate")),
        source: f.get("source"),
        manual_amount: f.get("source") === "manual" ? Number(f.get("manual") || 0) : null,
        monthly_override: f.get("own") ? Number(f.get("own")) : null,
      }),
    });
    setBusy(false);
    if (res.status === 503) return void toast("Goals need a one-time database step first (migration 0038).", "error", 6000);
    if (!res.ok) return void toast("Could not save that goal. Check the fields.", "error");
    toast("Goal added");
    setAdding(false);
    router.refresh();
  }

  async function remove(g: GoalView) {
    if (!(await undoableDelete(`Deleting “${g.goal.name}”`))) return;
    await fetch(`/api/money-goals/${g.goal.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <>
      {!available && (
        <div className="rounded-xl border border-warn-border bg-warn-wash px-4 py-3 text-sm">
          🟡 Goals are not switched on yet. They need one small database step (migration <code>0038_money_tools.sql</code>). Everything else on this page already works.
        </div>
      )}
      <section className={CARD} aria-label="Goals">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={EYEBROW}>Your goals</h2>
            <p className="mt-1 text-xs text-muted">Each goal uses the SIP you are really paying now, not an average.</p>
          </div>
          {available && (
            <button type="button" className={BTN_GOLD} onClick={() => setAdding((v) => !v)}>
              {adding ? "Close" : "+ New goal"}
            </button>
          )}
        </div>

        {adding && (
          <form onSubmit={add} className="mb-5 grid grid-cols-2 gap-3 rounded-xl border border-border bg-panel-alt p-4 sm:grid-cols-4">
            <label className={`${LABEL} col-span-2`}>
              Goal name
              <input name="name" required maxLength={80} placeholder="Child's education" className={FIELD} />
            </label>
            <label className={LABEL}>
              Icon
              <input name="emoji" maxLength={4} defaultValue="🎯" className={FIELD} />
            </label>
            <label className={LABEL}>
              Target (₹ lakh)
              <input name="target" type="number" required min={1} step="any" placeholder="500" className={FIELD} />
            </label>
            <label className={LABEL}>
              Target date <span className="opacity-70">(optional)</span>
              <input name="date" type="date" min={today} className={FIELD} />
            </label>
            <label className={LABEL}>
              Return % a year
              <input name="rate" type="number" required min={0} max={30} step="0.5" defaultValue={12} className={FIELD} />
            </label>
            <label className={`${LABEL} col-span-2`}>
              Saved so far comes from
              <select name="source" defaultValue="mf_all" className={FIELD}>
                <option value="mf_all">All family mutual funds</option>
                {profiles.map((p) => (
                  <option key={p.id} value={`mf:${p.id}`}>{p.name}&apos;s mutual funds</option>
                ))}
                <option value="manual">An amount I type</option>
              </select>
            </label>
            <label className={LABEL}>
              If typed: saved (₹)
              <input name="manual" type="number" min={0} step="any" className={FIELD} />
            </label>
            <label className={LABEL}>
              Own monthly (₹) <span className="opacity-70">(blank = real SIP)</span>
              <input name="own" type="number" min={0} step="any" className={FIELD} />
            </label>
            <div className="col-span-2 flex items-end gap-2 sm:col-span-4">
              <button className={BTN_GOLD} disabled={busy}>{busy ? "Saving…" : "Save goal"}</button>
              <button type="button" className={BTN_GHOST} onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </form>
        )}

        {goals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-strong p-6 text-center text-sm text-muted">
            {available ? "No goals yet. Add one, for example “₹5 Cr by 2040”, and see if your SIP is enough." : "Goals will show here once the database step is done."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {goals.map((g) => {
              const st = STATUS[g.result.status];
              return (
                <li key={g.goal.id} className="rounded-2xl border border-border bg-panel-alt p-4">
                  <div className="flex items-start gap-4">
                    <div className="relative">
                      <Ring pct={g.result.pct} />
                      <span className="absolute inset-0 grid place-items-center text-sm font-semibold tabular-nums">{Math.round(g.result.pct)}%</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate font-serif text-lg font-semibold">{g.goal.emoji ?? "🎯"} {g.goal.name}</h3>
                        <button type="button" onClick={() => remove(g)} aria-label={`Delete ${g.goal.name}`} className="text-xs text-muted hover:text-neg">Delete</button>
                      </div>
                      <p className="mt-0.5 text-sm tabular-nums">
                        {compactInr(g.current)} <span className="text-muted">of {compactInr(g.goal.target_amount)}</span>
                      </p>
                      <p className="text-[11px] text-muted">{g.sourceLabel}</p>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    <div className="rounded-lg border border-border p-2">
                      <dt className="text-muted">Monthly now</dt>
                      <dd className="font-semibold tabular-nums">{inr(g.monthly)}</dd>
                      <dd className="text-[10px] text-muted">{g.ownMonthly ? "your own figure" : "latest SIP"}</dd>
                    </div>
                    <div className="rounded-lg border border-border p-2">
                      <dt className="text-muted">Reached around</dt>
                      <dd className="font-semibold">{g.result.reachMonth ? ymLabel(g.result.reachMonth) : "80+ years"}</dd>
                    </div>
                    <div className="rounded-lg border border-border p-2">
                      <dt className="text-muted">{g.goal.target_date ? `Needed for ${dateLabel(g.goal.target_date)}` : "Return used"}</dt>
                      <dd className="font-semibold tabular-nums">{g.result.neededMonthly != null ? inr(g.result.neededMonthly) : `${g.goal.expected_return}% a year`}</dd>
                    </div>
                  </dl>
                  <p className={`mt-3 rounded-lg border px-3 py-2 text-xs ${st.cls}`}>
                    {st.dot} <b>{st.text}.</b>{" "}
                    {g.result.status === "behind" && g.result.shortfall != null && <>Add about <b className="tabular-nums">{inr(g.result.shortfall)}</b> a month to hit the date.</>}
                    {(g.result.status === "on_track" || g.result.status === "ahead") && <>Your SIP is enough for the date you set.</>}
                    {g.result.status === "no_date" && <>Add a target date to see the monthly amount you need.</>}
                    {g.result.status === "reached" && <>You already have more than the target.</>}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
