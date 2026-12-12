"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import type { CashFlowRow, CashFlowType, Market } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { undoableDelete } from "@/lib/toast";

const TYPE_LABELS: Record<CashFlowType, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  dividend: "Dividend",
  fee_other: "Other fee",
};

function EditCashFlowForm({
  market,
  cashFlow,
  onDone,
}: {
  market: Market;
  cashFlow: CashFlowRow;
  onDone: () => void;
}) {
  const router = useRouter();
  const [type, setType] = useState<CashFlowType>(cashFlow.type);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const amount = Number(data.get("amount"));
    const note = String(data.get("note") ?? "").trim();
    const inrRaw = String(data.get("inr_amount") ?? "").trim();
    const fxRaw = String(data.get("fx_rate") ?? "").trim();

    if (!date || !Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid date and a positive amount.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/cash-flows/${cashFlow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          type,
          amount,
          inr_amount: market === "US" && type === "deposit" && inrRaw ? Number(inrRaw) : null,
          fx_rate: market === "US" && type === "deposit" && fxRaw ? Number(fxRaw) : null,
          note: note || null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save changes.");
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
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-2 rounded-lg border border-border-strong bg-panel-alt p-2.5"
    >
      <label className="text-[11px] text-muted">
        Date
        <input
          type="date"
          name="date"
          required
          defaultValue={cashFlow.date}
          className="mt-0.5 block min-h-[36px] w-36 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[11px] text-muted">
        Type
        <select
          value={type}
          onChange={(e) => setType(e.target.value as CashFlowType)}
          className="mt-0.5 block min-h-[36px] rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        >
          {(Object.keys(TYPE_LABELS) as CashFlowType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-[11px] text-muted">
        {market === "IN" ? "Amount (₹)" : "Amount ($)"}
        <input
          type="number"
          step="any"
          min="0"
          name="amount"
          required
          defaultValue={cashFlow.amount}
          className="mt-0.5 block min-h-[36px] w-24 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      {market === "US" && type === "deposit" && (
        <>
          <label className="text-[11px] text-muted">
            INR sent
            <input
              type="number"
              step="any"
              min="0"
              name="inr_amount"
              defaultValue={cashFlow.inr_amount ?? ""}
              className="mt-0.5 block min-h-[36px] w-24 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
            />
          </label>
          <label className="text-[11px] text-muted">
            Rate (₹/$)
            <input
              type="number"
              step="any"
              min="0"
              name="fx_rate"
              defaultValue={cashFlow.fx_rate ?? ""}
              className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
            />
          </label>
        </>
      )}
      <input
        type="text"
        name="note"
        defaultValue={cashFlow.note ?? ""}
        aria-label="Note"
        placeholder="Note (optional)"
        className="min-h-[36px] w-36 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
      />
      <button
        type="submit"
        disabled={submitting}
        className="min-h-[36px] rounded-md border border-gold bg-gold px-2.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
      >
        {submitting ? "Saving…" : "Save"}
      </button>
      <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
        Cancel
      </button>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}

export function CashFlowsTable({ market, cashFlows }: { market: Market; cashFlows: CashFlowRow[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (!(await undoableDelete("Deleting this entry"))) return;
    await fetch(`/api/cash-flows/${id}`, { method: "DELETE" });
    router.refresh();
  }

  if (cashFlows.length === 0) {
    return <EmptyState>No deposits or withdrawals logged yet.</EmptyState>;
  }

  const newestFirst = [...cashFlows].reverse();

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-panel">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Date</th>
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Type</th>
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Amount</th>
            {market === "US" && <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">INR @ rate</th>}
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Note</th>
            <th scope="col" className="whitespace-nowrap px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {newestFirst.map((cf) => [
            <tr key={cf.id} className="border-b border-border/60">
              <td className="whitespace-nowrap px-3 py-2.5">{cf.date}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{TYPE_LABELS[cf.type]}</td>
              <td
                className={`whitespace-nowrap px-3 py-2.5 text-right ${cf.type === "withdrawal" || cf.type === "fee_other" ? "text-neg" : "text-pos"}`}
              >
                {cf.type === "withdrawal" || cf.type === "fee_other" ? "-" : "+"}
                {formatMoney(market, cf.amount)}
              </td>
              {market === "US" && (
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">
                  {cf.inr_amount !== null && cf.fx_rate !== null
                    ? `₹${cf.inr_amount.toLocaleString("en-IN")} @ ${cf.fx_rate}`
                    : "—"}
                </td>
              )}
              <td className="px-3 py-2.5 text-muted">{cf.note ?? "—"}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingId(editingId === cf.id ? null : cf.id)}
                    className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(cf.id)}
                    className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>,
            editingId === cf.id ? (
              <tr key={`${cf.id}-edit`} className="border-b border-border/60">
                <td colSpan={market === "US" ? 6 : 5} className="px-3 py-2.5">
                  <EditCashFlowForm market={market} cashFlow={cf} onDone={() => setEditingId(null)} />
                </td>
              </tr>
            ) : null,
          ])}
        </tbody>
      </table>
    </div>
  );
}
