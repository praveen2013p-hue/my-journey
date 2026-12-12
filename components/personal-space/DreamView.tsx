"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import { shortRupees } from "@/lib/personal-space/finance";
import { buildDreamNote, dreamProgress, parseDreamNote, type Milestone } from "@/lib/personal-space/milestones";
import { destinationGradient } from "@/lib/personal-space/travel";
import { compressImageToDataUrl } from "./LifeCategoryView";
import { undoableDelete } from "@/lib/toast";

/*
 * Dreams = a vision board plus goal tracking (the shape of the best
 * vision-board and goal apps). Stored as life_entries rows in the 'dream'
 * category: title, category_tag = life area, target_date, priority,
 * photo_url = board image, cost = rough cost (₹), done = achieved, and
 * the note holds "why it matters" plus a "- [ ] milestone" checklist.
 */

const AREAS = ["Career", "Health", "Family", "Wealth", "Travel", "Learning", "Home", "Experiences", "Giving"];
const AREA_ICON: Record<string, string> = {
  Career: "💼",
  Health: "💪",
  Family: "👨‍👩‍👧",
  Wealth: "💰",
  Travel: "🌍",
  Learning: "📚",
  Home: "🏡",
  Experiences: "✨",
  Giving: "🤝",
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function countdown(target: string | null, today: string): string | null {
  if (!target || !today) return null;
  const days = Math.round((Date.parse(target) - Date.parse(today)) / 86_400_000);
  if (days < 0) return `${Math.abs(days)} days overdue`;
  if (days === 0) return "Due today";
  if (days < 60) return `${days} days left`;
  const months = Math.round(days / 30.44);
  if (months < 24) return `${months} months left`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return `${y} yr${y > 1 ? "s" : ""}${m ? ` ${m} mo` : ""} left`;
}

function Board({ dream, className }: { dream: LifeEntryRow; className: string }) {
  if (dream.photo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={dream.photo_url} alt="" className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} flex items-center justify-center`} style={{ background: destinationGradient(dream.title) }}>
      <span className="text-[3em] leading-none drop-shadow">{AREA_ICON[dream.category_tag ?? ""] ?? "✦"}</span>
    </div>
  );
}

function ProgressBar({ value, achieved }: { value: number; achieved: boolean }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-chip-neutral">
      <div
        className="h-full rounded-full transition-[width] duration-700"
        style={{ width: `${Math.round(value * 100)}%`, background: achieved ? "var(--color-pos)" : "var(--color-gold)" }}
      />
    </div>
  );
}

function DreamCard({ dream, today, onOpen }: { dream: LifeEntryRow; today: string; onOpen: () => void }) {
  const { milestones } = parseDreamNote(dream.note);
  const progress = dreamProgress(milestones, dream.done);
  const left = dream.done ? null : countdown(dream.target_date, today);
  const tall = (dream.title.length + dream.id.charCodeAt(0)) % 3 === 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="ps-trip-card group mb-4 block w-full break-inside-avoid overflow-hidden rounded-2xl border border-border bg-panel text-left"
    >
      <div className="relative overflow-hidden">
        <Board dream={dream} className={`ps-trip-media w-full ${tall ? "h-64" : "h-44"}`} />
        {dream.done && (
          <span className="absolute right-3 top-3 rounded-full bg-pos px-2.5 py-1 text-[11px] font-bold text-white shadow">✓ Achieved</span>
        )}
        {dream.priority === "high" && !dream.done && (
          <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-[#f1d898] backdrop-blur">★ Top priority</span>
        )}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light">
          {AREA_ICON[dream.category_tag ?? ""] ?? "✦"} {dream.category_tag ?? "Dream"}
        </p>
        <h3 className="font-serif text-xl font-semibold leading-snug">{dream.title}</h3>
        <ProgressBar value={progress} achieved={dream.done} />
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            {milestones.length ? `${milestones.filter((m) => m.done).length} of ${milestones.length} steps` : "No steps yet"}
          </span>
          {left && <span className={left.includes("overdue") ? "text-neg" : ""}>{left}</span>}
        </div>
      </div>
    </button>
  );
}

interface FormState {
  title: string;
  area: string;
  target_date: string;
  priority: "" | "low" | "medium" | "high";
  cost: string;
  photo_url: string;
  why: string;
  steps: string;
}

function DreamForm({ dream, onClose }: { dream: LifeEntryRow | null; onClose: () => void }) {
  const router = useRouter();
  const parsed = parseDreamNote(dream?.note);
  const [v, setV] = useState<FormState>({
    title: dream?.title ?? "",
    area: dream?.category_tag ?? "",
    target_date: dream?.target_date ?? "",
    priority: dream?.priority ?? "",
    cost: dream?.cost != null ? String(dream.cost) : "",
    photo_url: dream?.photo_url ?? "",
    why: parsed.why,
    steps: parsed.milestones.map((m) => m.text).join("\n"),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v.title.trim()) {
      setError("Name your dream.");
      return;
    }
    const doneBefore = new Map(parsed.milestones.map((m) => [m.text, m.done]));
    const milestones: Milestone[] = v.steps
      .split(/\r?\n/)
      .map((t) => t.replace(/^\s*[-*]\s*(\[[ xX]\]\s*)?/, "").trim())
      .filter(Boolean)
      .map((text) => ({ text, done: doneBefore.get(text) ?? false }));
    const payload = {
      title: v.title.trim(),
      category_tag: v.area.trim() || null,
      target_date: v.target_date || null,
      priority: v.priority || null,
      cost: v.cost ? Number(v.cost) : null,
      photo_url: v.photo_url || null,
      note: buildDreamNote(v.why, milestones),
    };
    setSaving(true);
    setError(null);
    try {
      const res = dream
        ? await fetch(`/api/life-entries/${dream.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        : await fetch("/api/life-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "dream", ...payload }) });
      if (!res.ok) throw new Error("Couldn't save.");
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const field = "mt-1 block min-h-[42px] w-full rounded-xl border border-border-strong bg-field px-3 text-sm text-text";
  return (
    <form onSubmit={save} className="mj-fade-in flex flex-col gap-4 rounded-2xl border border-border bg-panel p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-2xl font-semibold">{dream ? "Edit dream" : "Pin a new dream"}</h3>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text">
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-muted lg:col-span-2">
          My dream
          <input value={v.title} onChange={set("title")} placeholder="e.g. Build a home by the hills" autoFocus className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Life area
          <input value={v.area} onChange={set("area")} list="dream-areas" placeholder="Career, Health…" className={field} />
          <datalist id="dream-areas">
            {AREAS.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </label>
        <label className="text-xs font-medium text-muted">
          Achieve by
          <input type="date" value={v.target_date} onChange={set("target_date")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted">
          Priority
          <select value={v.priority} onChange={set("priority")} className={field}>
            <option value="">Normal</option>
            <option value="high">Top priority</option>
            <option value="medium">Medium</option>
            <option value="low">Someday</option>
          </select>
        </label>
        <label className="text-xs font-medium text-muted">
          Rough cost (₹, optional)
          <input type="number" min="0" value={v.cost} onChange={set("cost")} className={field} />
        </label>
        <label className="text-xs font-medium text-muted lg:col-span-2">
          Vision-board picture
          <span className={`${field} flex cursor-pointer items-center gap-2 text-muted hover:text-text`}>
            🖼 {v.photo_url ? "Change picture" : "Upload a picture that inspires you"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const url = await compressImageToDataUrl(f, 1400, 0.78);
                  setV((cur) => ({ ...cur, photo_url: url }));
                } catch {
                  setError("Couldn't use that picture.");
                }
              }}
            />
          </span>
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="text-xs font-medium text-muted">
          Why it matters to me
          <textarea value={v.why} onChange={set("why")} rows={5} className="mt-1 block w-full rounded-xl border border-border-strong bg-field px-3 py-2 text-sm text-text" />
        </label>
        <label className="text-xs font-medium text-muted">
          Steps to get there (one per line)
          <textarea
            value={v.steps}
            onChange={set("steps")}
            rows={5}
            placeholder={"Save the down payment\nShortlist locations\nTalk to an architect"}
            className="mt-1 block w-full rounded-xl border border-border-strong bg-field px-3 py-2 text-sm text-text"
          />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={saving} className="min-h-[42px] rounded-full border border-gold bg-gold px-6 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
          {saving ? "Saving…" : dream ? "Save" : "Pin to board"}
        </button>
        {error && <span className="text-sm text-neg">{error}</span>}
      </div>
    </form>
  );
}

function DreamDetail({ dream, today, onClose, onEdit }: { dream: LifeEntryRow; today: string; onClose: () => void; onEdit: () => void }) {
  const router = useRouter();
  const parsed = parseDreamNote(dream.note);
  const [steps, setSteps] = useState<Milestone[]>(parsed.milestones);
  const [newStep, setNewStep] = useState("");
  const progress = dreamProgress(steps, dream.done);
  const left = dream.done ? null : countdown(dream.target_date, today);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function patch(body: Record<string, unknown>) {
    await fetch(`/api/life-entries/${dream.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    router.refresh();
  }
  function saveSteps(next: Milestone[]) {
    setSteps(next);
    void patch({ note: buildDreamNote(parsed.why, next) });
  }
  async function remove() {
    if (!(await undoableDelete(`Deleting "${dream.title}"`))) return;
    await fetch(`/api/life-entries/${dream.id}`, { method: "DELETE" });
    router.refresh();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={dream.title} onClick={(e) => e.stopPropagation()} className="mj-fade-in h-full w-full max-w-xl overflow-y-auto bg-bg shadow-2xl">
        <div className="relative h-64">
          <Board dream={dream} className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/20" />
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 h-9 w-9 rounded-full bg-black/55 text-white hover:bg-black/75">
            ✕
          </button>
          <div className="absolute inset-x-5 bottom-4 text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f1d898]">
              {AREA_ICON[dream.category_tag ?? ""] ?? "✦"} {dream.category_tag ?? "Dream"}
            </p>
            <h2 className="font-serif text-4xl font-semibold leading-tight">{dream.title}</h2>
          </div>
        </div>
        <div className="flex flex-col gap-6 p-5">
          <div className="grid grid-cols-3 gap-2.5">
            {[
              ["Progress", `${Math.round(progress * 100)}%`],
              ["Target", dream.target_date ? new Date(`${dream.target_date}T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "Someday"],
              [dream.done ? "Status" : "Time left", dream.done ? "Achieved 🎉" : (left ?? "—")],
            ].map(([k, val]) => (
              <div key={k} className="rounded-xl border border-border bg-panel px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wider text-muted">{k}</p>
                <p className="mt-0.5 text-sm font-semibold">{val}</p>
              </div>
            ))}
          </div>
          <ProgressBar value={progress} achieved={dream.done} />
          {dream.cost != null && <p className="text-sm text-muted">Rough cost: <b className="text-text">{shortRupees(dream.cost)}</b> · add it as a goal in Financial Plan to work out the monthly saving.</p>}
          {parsed.why && (
            <blockquote className="border-l-2 border-gold pl-4 font-serif text-lg italic leading-relaxed text-text">{parsed.why}</blockquote>
          )}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted">Steps to get there</h3>
            <ul className="flex flex-col gap-1.5">
              {steps.map((m, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl border border-border bg-panel px-3 py-2">
                  <button
                    type="button"
                    aria-pressed={m.done}
                    aria-label={`${m.text}: ${m.done ? "done" : "not done"}`}
                    onClick={() => saveSteps(steps.map((s, j) => (j === i ? { ...s, done: !s.done } : s)))}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${m.done ? "border-pos bg-pos text-white" : "border-border-strong"}`}
                  >
                    {m.done ? "✓" : ""}
                  </button>
                  <span className={`flex-1 text-sm ${m.done ? "text-muted line-through" : ""}`}>{m.text}</span>
                  <button type="button" onClick={() => saveSteps(steps.filter((_, j) => j !== i))} aria-label={`Remove ${m.text}`} className="text-xs text-muted hover:text-neg">
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newStep.trim()) return;
                saveSteps([...steps, { text: newStep.trim(), done: false }]);
                setNewStep("");
              }}
            >
              <input value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder="Add a step…" className="min-h-[38px] flex-1 rounded-lg border border-border-strong bg-field px-3 text-sm text-text" />
              <button type="submit" className="rounded-lg border border-gold-border px-3 text-sm font-medium text-gold-light hover:bg-gold-wash">
                + Add
              </button>
            </form>
          </section>
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => patch({ done: !dream.done })}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${dream.done ? "border-pos-border bg-pos-wash text-pos" : "border-gold bg-gold text-bg hover:bg-gold-hover"}`}
            >
              {dream.done ? "✓ Achieved" : "🎉 Mark achieved"}
            </button>
            <button type="button" onClick={onEdit} className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:bg-panel">
              ✎ Edit
            </button>
            <button type="button" onClick={remove} className="rounded-full border border-border-strong px-4 py-2 text-sm font-medium text-neg hover:bg-panel">
              Delete
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function DreamView({ entries }: { entries: LifeEntryRow[] }) {
  const [today, setToday] = useState("");
  const [view, setView] = useState<"board" | "timeline">("board");
  const [area, setArea] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setToday(todayIso()), []);

  const areas = useMemo(() => {
    const m = new Map<string, { total: number; done: number }>();
    for (const d of entries) {
      const k = d.category_tag ?? "Other";
      const cur = m.get(k) ?? { total: 0, done: 0 };
      cur.total++;
      if (d.done) cur.done++;
      m.set(k, cur);
    }
    return [...m.entries()].sort(([, a], [, b]) => b.total - a.total);
  }, [entries]);

  const visible = entries
    .filter((d) => !area || (d.category_tag ?? "Other") === area)
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.priority === "high" ? -1 : 0) - (b.priority === "high" ? -1 : 0) || (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999"));
  const achieved = entries.filter((d) => d.done).length;
  const active = entries.filter((d) => !d.done);
  const avg = active.length ? active.reduce((s, d) => s + dreamProgress(parseDreamNote(d.note).milestones, false), 0) / active.length : 0;
  const nextDue = active.filter((d) => d.target_date && d.target_date >= today).sort((a, b) => (a.target_date ?? "").localeCompare(b.target_date ?? ""))[0];
  const byYear = useMemo(() => {
    const m = new Map<string, LifeEntryRow[]>();
    for (const d of visible) {
      const y = d.target_date?.slice(0, 4) ?? "Someday";
      m.set(y, [...(m.get(y) ?? []), d]);
    }
    return [...m.entries()].sort(([a], [b]) => (a === "Someday" ? 1 : b === "Someday" ? -1 : a.localeCompare(b)));
  }, [visible]);
  const open = entries.find((d) => d.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-5">
      <header
        className="relative overflow-hidden rounded-2xl px-6 py-8 text-white sm:px-10"
        style={{ background: "radial-gradient(circle at 85% 20%, #f6bd60 0%, transparent 35%), linear-gradient(120deg, #1b1035 0%, #3c1f5e 45%, #7b2d6b 80%, #c0566b 100%)" }}
      >
        <span aria-hidden="true" className="pointer-events-none absolute right-8 top-6 text-4xl opacity-60">✦</span>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/70">Vision board</p>
        <h2 className="mt-1 font-serif text-4xl font-semibold sm:text-5xl">Dream it. Plan it. Live it.</h2>
        <p className="mt-2 max-w-lg text-sm text-white/80">
          {nextDue ? `Next up: ${nextDue.title}, ${countdown(nextDue.target_date, today)}.` : "Pin the life you want, then break it into steps."}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setForm({ id: null })}
            className="min-h-[42px] rounded-full bg-[#f1d898] px-5 text-sm font-semibold text-[#2a1d05] shadow-lg hover:bg-white"
          >
            + Pin a dream
          </button>
          {[
            [entries.length, "dreams"],
            [achieved, "achieved"],
            [`${Math.round(avg * 100)}%`, "average progress"],
          ].map(([n, label]) => (
            <span key={label as string} className="rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs backdrop-blur">
              <b className="text-sm">{n}</b> {label}
            </span>
          ))}
        </div>
      </header>

      {form && <DreamForm key={form.id ?? "new"} dream={form.id ? entries.find((d) => d.id === form.id) ?? null : null} onClose={() => setForm(null)} />}

      {areas.length > 0 && (
        <section className="rounded-2xl border border-border bg-panel p-4">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Life balance</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {areas.map(([name, c]) => (
              <button
                key={name}
                type="button"
                onClick={() => setArea(area === name ? null : name)}
                className={`rounded-lg px-2 py-1.5 text-left transition-colors ${area === name ? "bg-gold-wash" : "hover:bg-panel-alt"}`}
              >
                <span className="flex items-center justify-between text-sm">
                  <span>
                    {AREA_ICON[name] ?? "✦"} {name}
                  </span>
                  <span className="text-xs text-muted">
                    {c.done}/{c.total}
                  </span>
                </span>
                <span className="mt-1 block h-1 overflow-hidden rounded-full bg-chip-neutral">
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${(c.done / c.total) * 100}%` }} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-border-strong bg-panel p-1">
          {(
            [
              ["board", "▦ Board"],
              ["timeline", "↧ Timeline"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setView(k)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${view === k ? "bg-gold text-bg" : "text-muted hover:text-text"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {area && (
          <button type="button" onClick={() => setArea(null)} className="text-xs font-medium text-gold-light hover:underline">
            Showing {area} · show all
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-panel/60 px-6 py-12 text-center">
          <p className="font-serif text-2xl">Your board is empty.</p>
          <p className="mt-1 text-sm text-muted">Pin a dream, add a picture that inspires you, and list the first steps.</p>
        </div>
      ) : view === "board" ? (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          {visible.map((d) => (
            <DreamCard key={d.id} dream={d} today={today} onOpen={() => setOpenId(d.id)} />
          ))}
        </div>
      ) : (
        <ol className="relative ml-3 border-l-2 border-gold-border">
          {byYear.map(([year, list]) => (
            <li key={year} className="relative mb-6 pl-6">
              <span className="absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-gold bg-bg" />
              <h3 className="font-serif text-2xl font-semibold">{year}</h3>
              <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                {list.map((d) => {
                  const p = dreamProgress(parseDreamNote(d.note).milestones, d.done);
                  return (
                    <button key={d.id} type="button" onClick={() => setOpenId(d.id)} className="flex items-center gap-3 rounded-xl border border-border bg-panel p-3 text-left hover:border-gold-border">
                      <Board dream={d} className="h-12 w-12 shrink-0 rounded-lg text-[11px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{d.title}</span>
                        <span className="mt-1 block">
                          <ProgressBar value={p} achieved={d.done} />
                        </span>
                      </span>
                      <span className="text-xs text-muted">{d.done ? "✓" : `${Math.round(p * 100)}%`}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ol>
      )}

      {open && (
        <DreamDetail
          key={open.id + (open.note ?? "")}
          dream={open}
          today={today}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setForm({ id: open.id });
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}
