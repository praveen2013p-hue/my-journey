"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { McProfile, ReminderView } from "@/lib/money-tools/data";
import { toast, undoableDelete } from "@/lib/toast";
import { BTN_GHOST, BTN_GOLD, CARD, EYEBROW, FIELD, LABEL, dateLabel, inr } from "./ui";

const KIND_ICON: Record<string, string> = { sip: "📈", insurance: "🛡️", emi: "🏠", tax: "🧾", other: "📌" };
const FREQ: Record<string, string> = { monthly: "every month", quarterly: "every 3 months", half_yearly: "every 6 months", yearly: "every year", one_time: "one time" };
const URG = {
  overdue: { label: "Overdue", dot: "🔴", cls: "border-neg-border bg-neg-wash" },
  today: { label: "Today", dot: "🔴", cls: "border-neg-border bg-neg-wash" },
  soon: { label: "Soon", dot: "🟡", cls: "border-warn-border bg-warn-wash" },
  later: { label: "Later", dot: "🟢", cls: "border-border bg-panel-alt" },
} as const;

function when(r: ReminderView): string {
  if (r.daysAway < 0) return `${-r.daysAway} day${r.daysAway === -1 ? "" : "s"} late`;
  if (r.daysAway === 0) return "today";
  if (r.daysAway === 1) return "tomorrow";
  return `in ${r.daysAway} days`;
}

export function RemindersPanel({ reminders, profiles, available, today }: { reminders: ReminderView[]; profiles: McProfile[]; available: boolean; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [freq, setFreq] = useState("monthly");
  const [kind, setKind] = useState("sip");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  function prefillSip(p: McProfile) {
    setOpen(true);
    setKind("sip");
    setFreq("monthly");
    setTitle(`${p.name}'s SIP`);
    setAmount(String(p.sip || ""));
  }

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const res = await fetch("/api/money-reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind, title, frequency: freq,
        amount: amount ? Number(amount) : null,
        day_of_month: freq === "monthly" ? Number(f.get("day")) : null,
        due_date: freq === "monthly" ? null : f.get("date"),
        remind_days_before: Number(f.get("before") || 3),
      }),
    });
    setBusy(false);
    if (res.status === 503) return void toast("Reminders need a one-time database step first (migration 0038).", "error", 6000);
    if (!res.ok) return void toast("Could not save that reminder. Check the fields.", "error");
    toast("Reminder added");
    setOpen(false);
    setTitle("");
    setAmount("");
    router.refresh();
  }

  async function remove(r: ReminderView) {
    if (!(await undoableDelete(`Deleting “${r.title}”`))) return;
    await fetch(`/api/money-reminders/${r.id}`, { method: "DELETE" });
    router.refresh();
  }

  const due = reminders.filter((r) => r.urgency !== "later");

  return (
    <>
      {!available && (
        <div className="rounded-xl border border-warn-border bg-warn-wash px-4 py-3 text-sm">
          🟡 Your own reminders need one small database step (migration <code>0038_money_tools.sql</code>). Insurance and EMI dates from the Family Vault already show below.
        </div>
      )}
      <section className={CARD} aria-label="Reminders">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={EYEBROW}>Coming up</h2>
            <p className="mt-1 text-xs text-muted">
              {due.length > 0 ? `${due.length} need attention now.` : "Nothing is due soon."} Insurance and EMI dates come from your Family Vault automatically.
            </p>
          </div>
          {available && <button type="button" className={BTN_GOLD} onClick={() => setOpen((v) => !v)}>{open ? "Close" : "+ New reminder"}</button>}
        </div>

        {available && profiles.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
            Quick add SIP reminder:
            {profiles.map((p) => (
              <button key={p.id} type="button" onClick={() => prefillSip(p)} className="rounded-full border border-border-strong px-3 py-1 text-text hover:border-gold">
                {p.name} · {inr(p.sip)}
              </button>
            ))}
          </div>
        )}

        {open && (
          <form onSubmit={add} className="mb-5 grid grid-cols-2 gap-3 rounded-xl border border-border bg-panel-alt p-4 sm:grid-cols-4">
            <label className={LABEL}>
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value)} className={FIELD}>
                <option value="sip">SIP</option><option value="insurance">Insurance</option><option value="emi">EMI</option><option value="tax">Tax</option><option value="other">Other</option>
              </select>
            </label>
            <label className={`${LABEL} col-span-2`}>
              What
              <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} placeholder="Parag Parikh SIP" className={FIELD} />
            </label>
            <label className={LABEL}>
              Amount (₹)
              <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min={0} step="any" className={FIELD} />
            </label>
            <label className={LABEL}>
              How often
              <select value={freq} onChange={(e) => setFreq(e.target.value)} className={FIELD}>
                <option value="monthly">Every month</option><option value="quarterly">Every 3 months</option><option value="half_yearly">Every 6 months</option><option value="yearly">Every year</option><option value="one_time">One time</option>
              </select>
            </label>
            {freq === "monthly" ? (
              <label className={LABEL}>
                Day of month
                <input name="day" type="number" required min={1} max={31} defaultValue={5} className={FIELD} />
              </label>
            ) : (
              <label className={LABEL}>
                Next due date
                <input name="date" type="date" required min={today} className={FIELD} />
              </label>
            )}
            <label className={LABEL}>
              Warn me (days before)
              <input name="before" type="number" min={0} max={60} defaultValue={3} className={FIELD} />
            </label>
            <div className="col-span-2 flex items-end gap-2">
              <button className={BTN_GOLD} disabled={busy}>{busy ? "Saving…" : "Save reminder"}</button>
              <button type="button" className={BTN_GHOST} onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        )}

        {reminders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-strong p-6 text-center text-sm text-muted">No reminders yet. Add a SIP date, or put a premium due date in the Family Vault.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {reminders.map((r) => {
              const u = URG[r.urgency];
              return (
                <li key={r.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5 ${u.cls}`}>
                  <span className="text-xl" aria-hidden="true">{KIND_ICON[r.kind] ?? "📌"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.title}</p>
                    <p className="text-[11px] text-muted">
                      {dateLabel(r.dueDate)} · {FREQ[r.frequency]}
                      {r.origin === "vault" && " · from Family Vault"}
                      {r.note && ` · ${r.note}`}
                    </p>
                  </div>
                  {r.amount != null && r.amount > 0 && <span className="text-sm font-semibold tabular-nums">{inr(r.amount)}</span>}
                  <span className="rounded-full border border-border-strong px-2.5 py-0.5 text-[11px]">{u.dot} {u.label} · {when(r)}</span>
                  {r.origin === "own" && <button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.title}`} className="text-xs text-muted hover:text-neg">Delete</button>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
