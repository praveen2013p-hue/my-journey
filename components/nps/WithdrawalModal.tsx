"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { NpsEntryRow, NpsWithdrawalKind } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { monthLabel } from "@/lib/month-utils";
import { WITHDRAWAL_KIND_LABEL, type PartialWithdrawalStatus } from "@/lib/nps-withdrawal";
import { inputCls } from "./GrowthProjection";

const money = (n: number) => formatMoney("IN", n);

function thisMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Records a withdrawal. If the month already has an entry, only its
 * withdrawal, type and value are changed (that month's SIP stays);
 * otherwise a new month is added with nothing put in. Invested, gain,
 * XIRR, Net Worth and the projections all recompute from the saved rows.
 */
export function WithdrawalModal({
  entries,
  partial,
  onClose,
}: {
  entries: NpsEntryRow[];
  partial: PartialWithdrawalStatus;
  onClose: () => void;
}) {
  const router = useRouter();
  const latest = entries[entries.length - 1];
  const [month, setMonth] = useState(latest && latest.month.slice(0, 7) >= thisMonth() ? latest.month.slice(0, 7) : thisMonth());
  const [kind, setKind] = useState<NpsWithdrawalKind>("partial");
  const [amountText, setAmountText] = useState("");
  const [valueText, setValueText] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existing = useMemo(() => entries.find((e) => e.month.slice(0, 7) === month) ?? null, [entries, month]);
  const amount = Number(amountText) || 0;
  // Value after the withdrawal: what the month already said, less this amount.
  const before = existing?.current_value ?? latest?.current_value ?? 0;
  const suggestedAfter = Math.max(0, before - amount);
  const valueAfter = valueText === "" ? suggestedAfter : Number(valueText);
  const investedNow = entries.reduce((s, e) => s + e.amount_added - e.withdrawal, 0);
  const investedAfter = investedNow - (existing?.withdrawal ?? 0) + amount;
  const overLimit = kind === "partial" && amount > partial.limit + 0.5;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(month) || amount <= 0 || !Number.isFinite(valueAfter) || valueAfter < 0) {
      setError("Pick a month, an amount above 0 and the value left after it.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const notes = note.trim() ? (existing?.notes ? `${existing.notes} · ${note.trim()}` : note.trim()) : (existing?.notes ?? null);
      const res = existing
        ? await fetch(`/api/nps/${existing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ withdrawal: amount, withdrawal_kind: kind, current_value: valueAfter, notes }),
          })
        : await fetch("/api/nps", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              month,
              sip_amount: 0,
              lumpsum_amount: 0,
              stp_amount: 0,
              other_amount: 0,
              withdrawal: amount,
              withdrawal_kind: kind,
              planned_amount: null,
              current_value: valueAfter,
              notes,
            }),
          });
      if (!res.ok) throw new Error("Couldn't save the withdrawal.");
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Record a withdrawal">
      <div className="mj-scale-in max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-border bg-panel p-6 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold">Record a withdrawal</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text">
            ✕
          </button>
        </div>
        <form onSubmit={save} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted">
              Month
              <input className={`mt-1 ${inputCls}`} type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
            </label>
            <label className="text-xs text-muted">
              Type
              <select className={`mt-1 ${inputCls}`} value={kind} onChange={(e) => setKind(e.target.value as NpsWithdrawalKind)}>
                {(Object.keys(WITHDRAWAL_KIND_LABEL) as NpsWithdrawalKind[]).map((k) => (
                  <option key={k} value={k}>
                    {WITHDRAWAL_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="text-xs text-muted">
            Amount taken out ₹
            <input className={`nps-money-input mt-1 ${inputCls}`} type="number" inputMode="decimal" min="0" step="any" value={amountText} onChange={(e) => setAmountText(e.target.value)} required />
          </label>
          {kind === "partial" && (
            <p className={`rounded-lg px-3 py-2 text-xs ${overLimit ? "bg-warn-wash text-warn" : "bg-pos-wash text-pos"}`}>
              {overLimit
                ? `🟡 Above the 25% limit of ${money(partial.limit)}. NPS would not pay this much as a partial withdrawal; save only if that's what actually happened.`
                : `🟢 Limit right now: ${money(partial.limit)} (25% of your own contributions${partial.history.length ? " since the last one" : ""}). Tax-free.`}
            </p>
          )}
          <label className="text-xs text-muted">
            NPS value left after it ₹
            <input
              className={`nps-money-input mt-1 ${inputCls}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder={String(Math.round(suggestedAfter))}
              value={valueText}
              onChange={(e) => setValueText(e.target.value)}
            />
            <span className="mt-1 block text-[11px]">Blank = {money(suggestedAfter)} (the {existing ? "month's" : "latest"} value less this amount)</span>
          </label>
          <label className="text-xs text-muted">
            Note (optional)
            <input className={`mt-1 ${inputCls}`} type="text" placeholder="e.g. house, hospital" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>

          <div className="rounded-xl border border-border bg-panel-alt p-3 text-xs text-muted">
            {existing ? `Updates ${monthLabel(existing.month)} (its contribution stays as it is).` : `Adds ${monthLabel(`${month}-01`)} with nothing put in.`}
            <div className="mt-1">
              Net invested: <b className="text-text">{money(investedNow)}</b> → <b className="text-text">{money(investedAfter)}</b>. Gain, XIRR, Net Worth and projections update after saving.
            </div>
          </div>

          {error && <p className="text-sm text-neg">{error}</p>}
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
              {saving ? "Saving…" : "Save withdrawal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
