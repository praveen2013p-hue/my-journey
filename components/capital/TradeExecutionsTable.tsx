"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { TradeExecutionRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { InlineSellForm } from "./InlineSellForm";

function fmtQty(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function EditExecutionForm({ execution, onDone }: { execution: TradeExecutionRow; onDone: () => void }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const qty = Number(data.get("qty"));
    const price = Number(data.get("price"));
    const feesRaw = String(data.get("fees") ?? "").trim();
    const stopLossRaw = String(data.get("stop_loss") ?? "").trim();

    if (!date || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setError("Enter a valid date, quantity and price.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/trade-executions/${execution.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          qty,
          price,
          fees: feesRaw || 0,
          ...(execution.side === "buy" ? { stop_loss: stopLossRaw || null } : {}),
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
      <label className="text-[10px] text-muted">
        Date
        <input
          type="date"
          name="date"
          required
          defaultValue={execution.date}
          className="mt-0.5 block min-h-[36px] w-36 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[10px] text-muted">
        Qty
        <input
          type="number"
          step="any"
          min="0"
          name="qty"
          required
          defaultValue={execution.qty}
          className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[10px] text-muted">
        Price
        <input
          type="number"
          step="any"
          min="0"
          name="price"
          required
          defaultValue={execution.price}
          className="mt-0.5 block min-h-[36px] w-24 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[10px] text-muted">
        Fees
        <input
          type="number"
          step="any"
          min="0"
          name="fees"
          defaultValue={execution.fees || ""}
          className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      {execution.side === "buy" && (
        <label className="text-[10px] text-muted">
          Stop loss
          <input
            type="number"
            step="any"
            min="0"
            name="stop_loss"
            defaultValue={execution.stop_loss ?? ""}
            className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
          />
        </label>
      )}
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

export function TradeExecutionsTable({ executions }: { executions: TradeExecutionRow[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (!confirm("Delete this execution? FIFO matching will be recomputed without it. This can't be undone.")) return;
    await fetch(`/api/trade-executions/${id}`, { method: "DELETE" });
    router.refresh();
  }

  if (executions.length === 0) {
    return <EmptyState>No trades logged yet. Add your first buy above.</EmptyState>;
  }

  const newestFirst = [...executions].reverse();

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-panel">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Date</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Symbol</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Side</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Qty</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Price</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Fees</th>
            <th className="whitespace-nowrap px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {newestFirst.map((exec) => [
            <tr key={exec.id} className="border-b border-border/60">
              <td className="whitespace-nowrap px-3 py-2.5">{exec.date}</td>
              <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{exec.symbol}</td>
              <td className="whitespace-nowrap px-3 py-2.5">
                <Chip variant={exec.side === "buy" ? "green" : "red"}>{exec.side === "buy" ? "Buy" : "Sell"}</Chip>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">{fmtQty(exec.qty)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney("US", exec.price)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                {exec.fees > 0 ? formatMoney("US", exec.fees) : "—"}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                <div className="flex justify-end gap-2">
                  {exec.side === "buy" && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setSellingId(sellingId === exec.id ? null : exec.id);
                      }}
                      className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
                    >
                      Sell
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSellingId(null);
                      setEditingId(editingId === exec.id ? null : exec.id);
                    }}
                    className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(exec.id)}
                    className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>,
            editingId === exec.id ? (
              <tr key={`${exec.id}-edit`} className="border-b border-border/60">
                <td colSpan={7} className="px-3 py-2.5">
                  <EditExecutionForm execution={exec} onDone={() => setEditingId(null)} />
                </td>
              </tr>
            ) : null,
            sellingId === exec.id ? (
              <tr key={`${exec.id}-sell`} className="border-b border-border/60">
                <td colSpan={7} className="px-3 py-2.5">
                  <InlineSellForm symbol={exec.symbol} defaultQty={exec.qty} onDone={() => setSellingId(null)} />
                </td>
              </tr>
            ) : null,
          ])}
        </tbody>
      </table>
    </div>
  );
}
