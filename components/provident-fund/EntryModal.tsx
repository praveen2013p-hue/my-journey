"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { PfEntryKind, PfEntryRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { addMonths } from "@/lib/provident-fund";

const field = "min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-sm text-text";

const KIND_TABS: Array<{ kind: PfEntryKind; label: string; hint: string }> = [
  { kind: "contribution", label: "Monthly contribution", hint: "What went in for a month, from your payslip or passbook." },
  { kind: "withdrawal", label: "Withdrawal", hint: "Money taken out. Interest on it stops from this month, and every month after is recalculated." },
  { kind: "opening_balance", label: "Opening balance", hint: "Your passbook balance when you start tracking here. It earns interest from this month." },
];

function monthText(month: string) {
  return new Date(`${month}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * Adds a PF entry (optionally repeated for several months) or edits /
 * deletes one. `trigger` is what opens it.
 */
export function EntryModal({
  entry,
  defaultMonth,
  defaultKind = "contribution",
  suggestion,
  trigger,
}: {
  entry?: PfEntryRow;
  defaultMonth: string;
  defaultKind?: PfEntryKind;
  /** Last month's amounts, to prefill a new contribution. */
  suggestion?: { employee: number; employer: number } | null;
  trigger: (open: () => void) => ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const initial = () => ({
    kind: entry?.kind ?? defaultKind,
    month: (entry?.month ?? defaultMonth).slice(0, 7),
    employee: entry ? String(entry.employee_amount || "") : suggestion ? String(suggestion.employee) : "",
    employer: entry ? String(entry.employer_amount || "") : suggestion ? String(suggestion.employer) : "",
    withdrawal: entry ? String(entry.withdrawal_amount || "") : "",
    note: entry?.note ?? "",
    repeat: "1",
  });
  const [form, setForm] = useState(initial);
  const set = (k: keyof ReturnType<typeof initial>, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const repeat = Math.min(120, Math.max(1, Math.floor(Number(form.repeat)) || 1));
  const total = (Number(form.employee) || 0) + (Number(form.employer) || 0);
  const lastMonth = form.month ? addMonths(`${form.month}-01`, repeat - 1) : null;

  function show() {
    setForm(initial());
    setError(null);
    setConfirmDelete(false);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(entry ? `/api/provident-fund/${entry.id}` : "/api/provident-fund", {
        method: entry ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: form.kind,
          month: form.month,
          employee_amount: form.employee,
          employer_amount: form.employer,
          withdrawal_amount: form.withdrawal,
          note: form.note,
          ...(entry ? {} : { repeat_months: form.kind === "contribution" ? repeat : 1 }),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === "string" ? body.error : "Couldn't save.");
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!entry) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/provident-fund/${entry.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Couldn't delete.");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const tab = KIND_TABS.find((t) => t.kind === form.kind)!;

  return (
    <>
      {trigger(show)}
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={entry ? "Edit PF entry" : "Add PF entry"}
            onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          >
            <div className="flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-panel sm:rounded-2xl">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 className="font-serif text-xl font-semibold">{entry ? "Edit entry" : "Add to your PF"}</h2>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text">
                  ✕
                </button>
              </div>

              <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <div role="tablist" aria-label="Entry type" className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-panel-alt p-1">
                    {KIND_TABS.map((t) => (
                      <button
                        key={t.kind}
                        type="button"
                        role="tab"
                        aria-selected={form.kind === t.kind}
                        onClick={() => set("kind", t.kind)}
                        className={`min-h-[40px] rounded-lg px-1.5 text-xs font-semibold transition-colors sm:text-[13px] ${
                          form.kind === t.kind
                            ? t.kind === "withdrawal"
                              ? "bg-neg-wash text-neg"
                              : "bg-gold text-bg"
                            : "text-muted hover:text-text"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">{tab.hint}</p>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="col-span-2 text-xs text-muted sm:col-span-1">
                      {form.kind === "contribution" && repeat > 1 ? "First month" : "Month"}
                      <input type="month" required value={form.month} onChange={(e) => set("month", e.target.value)} className={`mt-1 ${field}`} />
                    </label>
                    {form.kind === "contribution" && !entry && (
                      <label className="col-span-2 text-xs text-muted sm:col-span-1">
                        Repeat for how many months
                        <input type="number" min="1" max="120" value={form.repeat} onChange={(e) => set("repeat", e.target.value)} className={`mt-1 ${field}`} />
                      </label>
                    )}

                    {form.kind === "withdrawal" ? (
                      <label className="col-span-2 text-xs text-muted">
                        Amount withdrawn (₹)
                        <input type="number" inputMode="decimal" step="any" min="0" required value={form.withdrawal} onChange={(e) => set("withdrawal", e.target.value)} placeholder="200000" className={`mt-1 ${field}`} />
                      </label>
                    ) : (
                      <>
                        <label className="text-xs text-muted">
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#c9a24a]" /> Your share (₹)</span>
                          <input type="number" inputMode="decimal" step="any" min="0" value={form.employee} onChange={(e) => set("employee", e.target.value)} placeholder="1800" className={`mt-1 ${field}`} />
                        </label>
                        <label className="text-xs text-muted">
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#5b8dbe]" /> Company share (₹)</span>
                          <input type="number" inputMode="decimal" step="any" min="0" value={form.employer} onChange={(e) => set("employer", e.target.value)} placeholder="550" className={`mt-1 ${field}`} />
                        </label>
                      </>
                    )}
                    <label className="col-span-2 text-xs text-muted">
                      Note (optional)
                      <input value={form.note} onChange={(e) => set("note", e.target.value)} maxLength={300} placeholder={form.kind === "withdrawal" ? "e.g. Home loan down payment" : "e.g. Includes VPF"} className={`mt-1 ${field}`} />
                    </label>
                  </div>

                  {form.kind !== "withdrawal" && (
                    <p className="mt-2 text-[11px] leading-relaxed text-muted">
                      Your share includes any VPF. For the company share use the EPF part shown in your passbook (the pension/EPS part is not in your PF balance).
                    </p>
                  )}

                  {form.kind === "contribution" && total > 0 && form.month && (
                    <div className="mt-3 rounded-lg bg-panel-alt p-3 text-xs">
                      <span className="text-muted">Adds </span>
                      <b className="tabular-nums">{formatMoney("IN", total)}</b>
                      <span className="text-muted"> a month</span>
                      {!entry && repeat > 1 && lastMonth && (
                        <>
                          <span className="text-muted"> for {repeat} months ({monthText(`${form.month}-01`)} to {monthText(lastMonth)}), </span>
                          <b className="tabular-nums">{formatMoney("IN", total * repeat)}</b>
                          <span className="text-muted"> in all</span>
                        </>
                      )}
                      .
                    </div>
                  )}
                  {error && <p className="mt-3 text-sm text-neg">{error}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
                  <div>
                    {entry &&
                      (confirmDelete ? (
                        <span className="flex items-center gap-2 text-sm">
                          <span className="text-neg">Delete?</span>
                          <button type="button" disabled={busy} onClick={remove} className="rounded-md border border-neg-border bg-neg-wash px-2.5 py-1 font-semibold text-neg">
                            Yes, delete
                          </button>
                          <button type="button" onClick={() => setConfirmDelete(false)} className="px-2 py-1 text-muted">
                            Keep
                          </button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setConfirmDelete(true)} className="text-sm text-muted hover:text-neg">
                          Delete
                        </button>
                      ))}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] rounded-lg border border-border-strong px-3.5 text-sm text-muted">
                      Cancel
                    </button>
                    <button type="submit" disabled={busy} className="min-h-[44px] rounded-lg border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
                      {busy ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** The gold "+ Add entry" header button. */
export function AddEntryButton(props: { defaultMonth: string; suggestion?: { employee: number; employer: number } | null; label?: string; kind?: PfEntryKind }) {
  return (
    <EntryModal
      defaultMonth={props.defaultMonth}
      defaultKind={props.kind}
      suggestion={props.kind === "contribution" || !props.kind ? props.suggestion : null}
      trigger={(open) => (
        <button
          type="button"
          onClick={open}
          className={
            props.kind === "withdrawal"
              ? "flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong px-3.5 text-sm font-semibold text-muted hover:border-neg-border hover:text-neg"
              : "flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
          }
        >
          {props.label ?? "+ Add entry"}
        </button>
      )}
    />
  );
}
