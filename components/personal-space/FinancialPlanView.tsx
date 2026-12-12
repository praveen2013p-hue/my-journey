"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import {
  goalHealth,
  inflate,
  lumpsumFutureValue,
  monthsUntil,
  requiredMonthlySip,
  retirementPlan,
  shortRupees,
  sipFutureValue,
  type GoalHealth,
} from "@/lib/personal-space/finance";
import { undoableDelete } from "@/lib/toast";

/*
 * Financial Plan = a goal-based planner (the shape of the best Indian
 * goal-planning apps). Goals are life_entries rows in 'financial_plan':
 * title, category_tag = goal type, cost = target in today's money,
 * price = saved so far, target_date, priority, done = achieved, note.
 * Expected return / inflation are the user's own assumptions, kept in this
 * browser. Every figure is a planning estimate, not advice.
 */

const ASSUMPTIONS_KEY = "mj.personalSpace.finAssumptions";

const TEMPLATES: Array<{ type: string; icon: string; title: string; years: number }> = [
  { type: "Emergency fund", icon: "🛟", title: "Emergency fund (6 months)", years: 1 },
  { type: "Retirement", icon: "🌅", title: "Retire comfortably", years: 20 },
  { type: "Education", icon: "🎓", title: "Child's higher education", years: 15 },
  { type: "House", icon: "🏡", title: "House down payment", years: 5 },
  { type: "Car", icon: "🚗", title: "New car", years: 3 },
  { type: "Wedding", icon: "💍", title: "Wedding", years: 4 },
  { type: "Travel", icon: "✈️", title: "Dream vacation", years: 2 },
  { type: "Other", icon: "🎯", title: "", years: 3 },
];
const ICON = Object.fromEntries(TEMPLATES.map((t) => [t.type, t.icon]));

const HEALTH: Record<GoalHealth, { label: string; cls: string }> = {
  done: { label: "🟢 Achieved", cls: "border-pos-border bg-pos-wash text-pos" },
  on_track: { label: "🟢 On track", cls: "border-pos-border bg-pos-wash text-pos" },
  needs_attention: { label: "🟡 Needs attention", cls: "border-warn-border bg-warn-wash text-warn" },
  off_track: { label: "🔴 Off track", cls: "border-neg-border bg-neg-wash text-neg" },
  no_date: { label: "⚪ No date set", cls: "border-border-strong text-muted" },
  just_started: { label: "🔵 Just started", cls: "border-border-strong text-muted" },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addYears(iso: string, years: number): string {
  return `${Number(iso.slice(0, 4)) + years}${iso.slice(4)}`;
}

interface Assumptions {
  returnPct: number;
  inflationPct: number;
}

function Ring({ pct, color, size = 76 }: { pct: number; color: string; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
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
          style={{ transition: "stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-bold">{Math.round(Math.min(1, pct) * 100)}%</span>
    </div>
  );
}

interface GoalCalc {
  goal: LifeEntryRow;
  target: number;
  futureTarget: number;
  saved: number;
  months: number;
  sip: number;
  health: GoalHealth;
}

function calc(goal: LifeEntryRow, a: Assumptions, today: string): GoalCalc {
  const target = goal.cost ?? 0;
  const saved = goal.price ?? 0;
  const months = goal.target_date ? monthsUntil(today, goal.target_date) : 0;
  const futureTarget = inflate(target, a.inflationPct, months / 12);
  const sip = goal.done || !goal.target_date ? 0 : requiredMonthlySip(futureTarget, saved, a.returnPct, months);
  const health = goalHealth({ target: futureTarget, saved, achieved: goal.done, createdIso: goal.created_at, todayIso: today, targetIso: goal.target_date });
  return { goal, target, futureTarget, saved, months, sip, health };
}

function GoalCard({ c, onEdit }: { c: GoalCalc; onEdit: () => void }) {
  const router = useRouter();
  const [saved, setSaved] = useState(String(c.saved || ""));
  const [busy, setBusy] = useState(false);
  const { goal } = c;
  const pct = c.futureTarget > 0 ? c.saved / c.futureTarget : goal.done ? 1 : 0;
  const color = c.health === "off_track" ? "var(--color-neg)" : c.health === "needs_attention" ? "var(--color-warn)" : "var(--color-pos)";

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await fetch(`/api/life-entries/${goal.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mj-fade-in flex flex-col gap-4 rounded-2xl border border-border bg-panel p-5">
      <div className="flex items-start gap-4">
        <Ring pct={pct} color={color} />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            {ICON[goal.category_tag ?? ""] ?? "🎯"} {goal.category_tag ?? "Goal"}
            {goal.priority === "high" ? " · ★ Priority" : ""}
          </p>
          <h3 className="truncate font-serif text-xl font-semibold">{goal.title}</h3>
          <span className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${HEALTH[c.health].cls}`}>{HEALTH[c.health].label}</span>
        </div>
        <button type="button" onClick={onEdit} className="rounded-lg border border-border-strong px-2.5 py-1 text-xs text-muted hover:text-text">
          Edit
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {[
          ["Target today", c.target ? shortRupees(c.target) : "—"],
          ["With inflation", c.target && goal.target_date ? shortRupees(c.futureTarget) : "—"],
          ["Saved", shortRupees(c.saved)],
          ["By", goal.target_date ? new Date(`${goal.target_date}T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-panel-alt px-3 py-2">
            <p className="text-[11px] uppercase tracking-wider text-muted">{k}</p>
            <p className="font-semibold">{v}</p>
          </div>
        ))}
      </div>

      {!goal.done && goal.target_date && c.target > 0 && (
        <p className="rounded-xl border border-gold-border bg-gold-wash px-3.5 py-2.5 text-sm">
          {c.sip > 0 ? (
            <>
              Invest about <b className="text-gold-light">{shortRupees(c.sip)}/month</b> for {c.months} months to get there.
            </>
          ) : (
            <>What you&apos;ve saved should grow to cover this. 🎉</>
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-muted">
          Saved so far ₹
          <input
            type="number"
            min="0"
            value={saved}
            onChange={(e) => setSaved(e.target.value)}
            className="min-h-[34px] w-32 rounded-lg border border-border-strong bg-field px-2 text-sm text-text"
          />
        </label>
        <button
          type="button"
          disabled={busy || Number(saved || 0) === c.saved}
          onClick={() => patch({ price: saved ? Number(saved) : null })}
          className="min-h-[34px] rounded-lg border border-gold-border px-3 text-xs font-medium text-gold-light hover:bg-gold-wash disabled:opacity-40"
        >
          Update
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => patch({ done: !goal.done })}
          className={`ml-auto min-h-[34px] rounded-lg border px-3 text-xs font-medium ${goal.done ? "border-pos-border bg-pos-wash text-pos" : "border-border-strong hover:bg-panel-alt"}`}
        >
          {goal.done ? "✓ Achieved" : "Mark achieved"}
        </button>
      </div>
    </div>
  );
}

function GoalForm({ goal, today, onClose }: { goal: LifeEntryRow | null; today: string; onClose: () => void }) {
  const router = useRouter();
  const [v, setV] = useState({
    title: goal?.title ?? "",
    type: goal?.category_tag ?? "",
    cost: goal?.cost != null ? String(goal.cost) : "",
    price: goal?.price != null ? String(goal.price) : "",
    target_date: goal?.target_date ?? "",
    priority: goal?.priority ?? "",
    note: goal?.note ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v.title.trim()) {
      setError("Name the goal.");
      return;
    }
    const payload = {
      title: v.title.trim(),
      category_tag: v.type || null,
      cost: v.cost ? Number(v.cost) : null,
      price: v.price ? Number(v.price) : null,
      target_date: v.target_date || null,
      priority: v.priority || null,
      note: v.note.trim() || null,
    };
    setSaving(true);
    setError(null);
    try {
      const res = goal
        ? await fetch(`/api/life-entries/${goal.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        : await fetch("/api/life-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "financial_plan", ...payload }) });
      if (!res.ok) throw new Error("Couldn't save.");
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!goal || !(await undoableDelete(`Deleting "${goal.title}"`))) return;
    await fetch(`/api/life-entries/${goal.id}`, { method: "DELETE" });
    router.refresh();
    onClose();
  }

  const field = "mt-1 block min-h-[42px] w-full rounded-xl border border-border-strong bg-field px-3 text-sm text-text";
  return (
    <form onSubmit={save} className="mj-fade-in flex flex-col gap-4 rounded-2xl border border-border bg-panel p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-2xl font-semibold">{goal ? "Edit goal" : "New goal"}</h3>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text">
          Cancel
        </button>
      </div>
      {!goal && (
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.type}
              type="button"
              onClick={() => setV((cur) => ({ ...cur, type: t.type, title: t.title || cur.title, target_date: cur.target_date || (today ? addYears(today, t.years) : "") }))}
              className={`rounded-full border px-3 py-1.5 text-sm ${v.type === t.type ? "border-gold bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted hover:text-text"}`}
            >
              {t.icon} {t.type}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-medium text-muted sm:col-span-2 lg:col-span-1">
          Goal name
          <input value={v.title} onChange={set("title")} autoFocus className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Cost in today&apos;s money (₹)
          <input type="number" min="0" value={v.cost} onChange={set("cost")} placeholder="e.g. 2500000" className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Target date
          <input type="date" value={v.target_date} onChange={set("target_date")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Saved so far (₹)
          <input type="number" min="0" value={v.price} onChange={set("price")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Priority
          <select value={v.priority} onChange={set("priority")} className={field}>
            <option value="">Normal</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="text-xs font-medium text-muted">
          Notes
          <input value={v.note} onChange={set("note")} placeholder="Where the money is kept, etc." className={field} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="min-h-[42px] rounded-full border border-gold bg-gold px-6 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
          {saving ? "Saving…" : goal ? "Save" : "Add goal"}
        </button>
        {goal && (
          <button type="button" onClick={remove} className="text-sm text-neg hover:underline">
            Delete goal
          </button>
        )}
        {error && <span className="text-sm text-neg">{error}</span>}
      </div>
    </form>
  );
}

function NumberField({ label, value, onChange, suffix, step = 1 }: { label: string; value: number; onChange: (n: number) => void; suffix?: string; step?: number }) {
  return (
    <label className="text-xs font-medium text-muted">
      {label}
      <span className="mt-1 flex min-h-[40px] items-center rounded-xl border border-border-strong bg-field px-3">
        <input type="number" step={step} min="0" value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(Number(e.target.value))} className="w-full bg-transparent text-sm text-text outline-none" />
        {suffix && <span className="ml-1 text-xs text-muted">{suffix}</span>}
      </span>
    </label>
  );
}

function SplitBar({ invested, total }: { invested: number; total: number }) {
  const pct = total > 0 ? (invested / total) * 100 : 0;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-chip-neutral">
        <div className="h-full bg-[#5aa9e6]" style={{ width: `${pct}%` }} />
        <div className="h-full bg-pos" style={{ width: `${100 - pct}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#5aa9e6]" />
          Invested {shortRupees(invested)}
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-pos" />
          Growth {shortRupees(Math.max(0, total - invested))}
        </span>
      </div>
    </div>
  );
}

type Tool = "sip" | "lumpsum" | "retirement" | "emergency";

function Tools({ a }: { a: Assumptions }) {
  const [tool, setTool] = useState<Tool>("sip");
  const [sip, setSip] = useState({ monthly: 10000, years: 15, stepUp: 10 });
  const [lump, setLump] = useState({ amount: 500000, years: 10 });
  const [ret, setRet] = useState({ currentAge: 35, retireAge: 55, lifeExpectancy: 85, expense: 60000, saved: 0, after: 7 });
  const [em, setEm] = useState({ expense: 60000, months: 6, saved: 0 });

  const sipResult = useMemo(() => {
    let total = 0;
    let invested = 0;
    let monthly = sip.monthly;
    for (let y = 0; y < sip.years; y++) {
      total = lumpsumFutureValue(total, a.returnPct, 12) + sipFutureValue(monthly, a.returnPct, 12);
      invested += monthly * 12;
      monthly *= 1 + sip.stepUp / 100;
    }
    return { total, invested };
  }, [sip, a.returnPct]);
  const lumpTotal = lumpsumFutureValue(lump.amount, a.returnPct, lump.years * 12);
  const retire = retirementPlan({
    currentAge: ret.currentAge,
    retireAge: ret.retireAge,
    lifeExpectancy: ret.lifeExpectancy,
    monthlyExpenseToday: ret.expense,
    inflationPct: a.inflationPct,
    returnBeforePct: a.returnPct,
    returnAfterPct: ret.after,
    savedSoFar: ret.saved,
  });
  const emTarget = em.expense * em.months;

  const tabs: Array<[Tool, string]> = [
    ["sip", "📈 SIP / step-up"],
    ["lumpsum", "💰 Lumpsum"],
    ["retirement", "🌅 Retirement"],
    ["emergency", "🛟 Emergency fund"],
  ];

  const big = (label: string, value: string, tone = "text-text") => (
    <div className="rounded-xl bg-panel-alt px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
      <p className={`font-serif text-2xl font-semibold ${tone}`}>{value}</p>
    </div>
  );

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-serif text-2xl font-semibold">Planning tools</h3>
        <div className="flex flex-wrap gap-1 rounded-full border border-border-strong p-1">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTool(k)} className={`rounded-full px-3 py-1.5 text-xs font-medium ${tool === k ? "bg-gold text-bg" : "text-muted hover:text-text"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tool === "sip" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Monthly SIP" suffix="₹" value={sip.monthly} onChange={(n) => setSip({ ...sip, monthly: n })} step={500} />
            <NumberField label="Years" value={sip.years} onChange={(n) => setSip({ ...sip, years: Math.min(50, n) })} />
            <NumberField label="Yearly step-up" suffix="%" value={sip.stepUp} onChange={(n) => setSip({ ...sip, stepUp: n })} />
            <div className="text-xs text-muted">Expected return {a.returnPct}% (change it above)</div>
          </div>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {big("You'll have", shortRupees(sipResult.total), "text-pos")}
              {big("You invest", shortRupees(sipResult.invested))}
            </div>
            <SplitBar invested={sipResult.invested} total={sipResult.total} />
          </div>
        </div>
      )}

      {tool === "lumpsum" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="One-time amount" suffix="₹" value={lump.amount} onChange={(n) => setLump({ ...lump, amount: n })} step={10000} />
            <NumberField label="Years" value={lump.years} onChange={(n) => setLump({ ...lump, years: Math.min(50, n) })} />
          </div>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {big("Grows to", shortRupees(lumpTotal), "text-pos")}
              {big("In today's money", shortRupees(lumpTotal / Math.pow(1 + a.inflationPct / 100, lump.years)))}
            </div>
            <SplitBar invested={lump.amount} total={lumpTotal} />
          </div>
        </div>
      )}

      {tool === "retirement" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Your age" value={ret.currentAge} onChange={(n) => setRet({ ...ret, currentAge: n })} />
            <NumberField label="Retire at" value={ret.retireAge} onChange={(n) => setRet({ ...ret, retireAge: n })} />
            <NumberField label="Plan until age" value={ret.lifeExpectancy} onChange={(n) => setRet({ ...ret, lifeExpectancy: n })} />
            <NumberField label="Monthly expenses today" suffix="₹" value={ret.expense} onChange={(n) => setRet({ ...ret, expense: n })} step={1000} />
            <NumberField label="Already saved for it" suffix="₹" value={ret.saved} onChange={(n) => setRet({ ...ret, saved: n })} step={10000} />
            <NumberField label="Return after retiring" suffix="%" value={ret.after} onChange={(n) => setRet({ ...ret, after: n })} step={0.5} />
          </div>
          <div className="grid grid-cols-2 gap-3 self-start">
            {big("Corpus needed", shortRupees(retire.corpusNeeded), "text-gold-light")}
            {big("Monthly SIP needed", shortRupees(retire.monthlySipNeeded), retire.monthlySipNeeded > 0 ? "text-text" : "text-pos")}
            {big("Expenses at retirement", `${shortRupees(retire.monthlyExpenseAtRetirement)}/mo`)}
            {big("Your savings grow to", shortRupees(retire.savedGrown))}
          </div>
        </div>
      )}

      {tool === "emergency" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Monthly must-pay expenses" suffix="₹" value={em.expense} onChange={(n) => setEm({ ...em, expense: n })} step={1000} />
            <NumberField label="Months to cover" value={em.months} onChange={(n) => setEm({ ...em, months: n })} />
            <NumberField label="Kept aside now" suffix="₹" value={em.saved} onChange={(n) => setEm({ ...em, saved: n })} step={10000} />
          </div>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {big("Fund needed", shortRupees(emTarget))}
              {big(em.saved >= emTarget ? "Fully covered" : "Still to set aside", shortRupees(Math.max(0, emTarget - em.saved)), em.saved >= emTarget ? "text-pos" : "text-warn")}
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-chip-neutral">
              <div className="h-full rounded-full bg-pos" style={{ width: `${emTarget ? Math.min(100, (em.saved / emTarget) * 100) : 0}%` }} />
            </div>
            <p className="text-xs text-muted">Most planners suggest 6 months of expenses, kept somewhere you can reach quickly.</p>
          </div>
        </div>
      )}
      <p className="text-[11px] text-muted">Estimates from your own assumptions, compounded monthly. Not financial advice.</p>
    </section>
  );
}

export function FinancialPlanView({ entries, currentNetWorth }: { entries: LifeEntryRow[]; currentNetWorth: number | null | undefined }) {
  const [today, setToday] = useState("");
  const [a, setA] = useState<Assumptions>({ returnPct: 12, inflationPct: 6 });
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  const [view, setView] = useState<"goals" | "tools">("goals");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(todayIso());
    try {
      const raw = window.localStorage.getItem(ASSUMPTIONS_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Partial<Assumptions>;
        if (typeof p.returnPct === "number" && typeof p.inflationPct === "number") setA({ returnPct: p.returnPct, inflationPct: p.inflationPct });
      }
    } catch {
      // ignore
    }
  }, []);

  function setAssumption(next: Assumptions) {
    setA(next);
    try {
      window.localStorage.setItem(ASSUMPTIONS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const t = today || "1970-01-01";
  const goals = useMemo(
    () =>
      entries
        .map((g) => calc(g, a, t))
        .sort((x, y) => Number(x.goal.done) - Number(y.goal.done) || (x.goal.target_date ?? "9999").localeCompare(y.goal.target_date ?? "9999")),
    [entries, a, t],
  );
  const active = goals.filter((g) => !g.goal.done);
  const totalTarget = active.reduce((s, g) => s + g.futureTarget, 0);
  const totalSaved = active.reduce((s, g) => s + Math.min(g.saved, g.futureTarget || g.saved), 0);
  const totalSip = active.reduce((s, g) => s + g.sip, 0);
  const counts = { on: 0, attention: 0, off: 0 };
  for (const g of active) {
    if (g.health === "on_track") counts.on++;
    else if (g.health === "needs_attention") counts.attention++;
    else if (g.health === "off_track") counts.off++;
  }
  const withDates = active.filter((g) => g.goal.target_date);
  const lastMonths = Math.max(12, ...withDates.map((g) => g.months));

  return (
    <div className="flex flex-col gap-5">
      <header className="relative overflow-hidden rounded-2xl px-6 py-8 text-white sm:px-10" style={{ background: "linear-gradient(120deg, #0d2b1f 0%, #14503a 45%, #1f7a55 80%, #c9a24a 130%)" }}>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/70">Financial plan</p>
        <h2 className="mt-1 font-serif text-4xl font-semibold sm:text-5xl">Every goal, funded on time.</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Net worth now", currentNetWorth != null ? shortRupees(currentNetWorth) : "—"],
            ["Goals need (inflation-adjusted)", shortRupees(totalTarget)],
            ["Saved towards them", `${shortRupees(totalSaved)}${totalTarget ? ` · ${Math.round((totalSaved / totalTarget) * 100)}%` : ""}`],
            ["Monthly investing needed", shortRupees(totalSip)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
              <p className="text-[11px] uppercase tracking-wider text-white/70">{k}</p>
              <p className="mt-0.5 text-xl font-bold">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => setForm({ id: null })} className="min-h-[40px] rounded-full bg-[#f1d898] px-5 text-sm font-semibold text-[#1d2a12] shadow-lg hover:bg-white">
            + New goal
          </button>
          <span className="rounded-full bg-white/10 px-3 py-1.5">🟢 {counts.on} on track</span>
          <span className="rounded-full bg-white/10 px-3 py-1.5">🟡 {counts.attention} need attention</span>
          <span className="rounded-full bg-white/10 px-3 py-1.5">🔴 {counts.off} off track</span>
        </div>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-border-strong bg-panel p-1">
          {(
            [
              ["goals", "🎯 Goals"],
              ["tools", "🧮 Calculators"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${view === k ? "bg-gold text-bg" : "text-muted hover:text-text"}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2 rounded-xl border border-border bg-panel px-3 py-2">
          <span className="pb-2 text-[11px] uppercase tracking-wider text-muted">My assumptions</span>
          <div className="w-28">
            <NumberField label="Return / yr" suffix="%" step={0.5} value={a.returnPct} onChange={(n) => setAssumption({ ...a, returnPct: n })} />
          </div>
          <div className="w-28">
            <NumberField label="Inflation / yr" suffix="%" step={0.5} value={a.inflationPct} onChange={(n) => setAssumption({ ...a, inflationPct: n })} />
          </div>
        </div>
      </div>

      {form && <GoalForm key={form.id ?? "new"} goal={form.id ? entries.find((g) => g.id === form.id) ?? null : null} today={today} onClose={() => setForm(null)} />}

      {view === "tools" ? (
        <Tools a={a} />
      ) : goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-panel/60 px-6 py-12 text-center">
          <p className="font-serif text-2xl">No goals yet.</p>
          <p className="mt-1 text-sm text-muted">Start with an emergency fund, then add the big ones: home, education, retirement.</p>
        </div>
      ) : (
        <>
          {withDates.length > 1 && (
            <section className="rounded-2xl border border-border bg-panel p-5">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted">Goal timeline</h3>
              <div className="flex flex-col gap-2">
                {withDates.map((g) => (
                  <div key={g.goal.id} className="flex items-center gap-3 text-sm">
                    <span className="w-40 shrink-0 truncate">
                      {ICON[g.goal.category_tag ?? ""] ?? "🎯"} {g.goal.title}
                    </span>
                    <div className="relative h-5 flex-1 rounded-full bg-chip-neutral">
                      <div className="absolute inset-y-0 left-0 rounded-full bg-gold/30" style={{ width: `${(g.months / lastMonths) * 100}%` }} />
                      <div
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: `${(g.months / lastMonths) * 100 * Math.min(1, g.futureTarget ? g.saved / g.futureTarget : 0)}%`,
                          background: g.health === "off_track" ? "var(--color-neg)" : g.health === "needs_attention" ? "var(--color-warn)" : "var(--color-pos)",
                        }}
                      />
                    </div>
                    <span className="w-20 shrink-0 text-right text-xs text-muted">{g.goal.target_date?.slice(0, 4)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted">Bar length = time left; filled part = share already saved.</p>
            </section>
          )}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {goals.map((g) => (
              <GoalCard key={g.goal.id + String(g.saved)} c={g} onEdit={() => setForm({ id: g.goal.id })} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
