"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import { buildTradeLog } from "@/lib/capital-ledger";
import type { Market, TradeExecutionRow } from "@/lib/db/schema-types";
import type { ClosedLot, OpenLot, UnmatchedSell } from "@/lib/fifo";
import { colorForSigned, formatMoney, formatPct } from "@/lib/format-money";
import { InlineSellForm } from "./InlineSellForm";

/** Status | Symbol | Buy date | Buy price | Sell date | Sell price | Qty | Fees | Return | Days | (actions) */
const COLUMN_COUNT = 11;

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

export function TradeExecutionsTable({
  market,
  executions,
  closedLots,
  openLots,
  unmatchedSells,
}: {
  market: Market;
  executions: TradeExecutionRow[];
  closedLots: ClosedLot[];
  openLots: OpenLot[];
  unmatchedSells: UnmatchedSell[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);
  const [detailsKey, setDetailsKey] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (!confirm("Delete this execution? FIFO matching will be recomputed without it. This can't be undone.")) return;
    await fetch(`/api/trade-executions/${id}`, { method: "DELETE" });
    router.refresh();
  }

  /**
   * One raw execution's row(s) - used both for a buy still holding open
   * quantity (with a Sell action) and for a completed trade's expanded
   * Details (its underlying buy/sell, without one - selling further
   * against an already fully-closed buy makes no sense).
   */
  function executionRows(execution: TradeExecutionRow, { withSell }: { withSell: boolean }) {
    const isBuy = execution.side === "buy";
    // A still-open buy (withSell: true - that's exactly the case where there's
    // remaining qty to close) reads as "Trade Open," not "Buy" - "Buy" is a
    // historical execution side, meaningful once a trade has actually closed
    // (shown inside a Completed row's Details, withSell: false there). Its own
    // gold chip (same "active/highlighted" accent as Breakouts' "New") keeps
    // it visually distinct from both green Completed and red Unmatched.
    const isOpen = isBuy && withSell;
    const statusLabel = isOpen ? "Trade Open" : isBuy ? "Buy" : "Sell";
    const statusVariant = isOpen ? "gold" : isBuy ? "green" : "red";
    const out = [
      <tr key={execution.id} className="border-b border-border/60">
        <td className="whitespace-nowrap px-3 py-2.5">
          <Chip variant={statusVariant}>{statusLabel}</Chip>
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{execution.symbol}</td>
        <td className="whitespace-nowrap px-3 py-2.5">{isBuy ? execution.date : "—"}</td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right">
          {isBuy ? formatMoney(market, execution.price) : "—"}
        </td>
        <td className="whitespace-nowrap px-3 py-2.5">{!isBuy ? execution.date : "—"}</td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right">
          {!isBuy ? formatMoney(market, execution.price) : "—"}
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right">{fmtQty(execution.qty)}</td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">
          {execution.fees > 0 ? formatMoney(market, execution.fees) : "—"}
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">—</td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">—</td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right">
          <div className="flex justify-end gap-2">
            {withSell && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setSellingId(sellingId === execution.id ? null : execution.id);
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
                setEditingId(editingId === execution.id ? null : execution.id);
              }}
              className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDelete(execution.id)}
              className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
            >
              Delete
            </button>
          </div>
        </td>
      </tr>,
    ];
    if (editingId === execution.id) {
      out.push(
        <tr key={`${execution.id}-edit`} className="border-b border-border/60">
          <td colSpan={COLUMN_COUNT} className="px-3 py-2.5">
            <EditExecutionForm execution={execution} onDone={() => setEditingId(null)} />
          </td>
        </tr>,
      );
    }
    if (withSell && sellingId === execution.id) {
      out.push(
        <tr key={`${execution.id}-sell`} className="border-b border-border/60">
          <td colSpan={COLUMN_COUNT} className="px-3 py-2.5">
            <InlineSellForm
              market={market}
              symbol={execution.symbol}
              defaultQty={execution.qty}
              onDone={() => setSellingId(null)}
            />
          </td>
        </tr>,
      );
    }
    return out;
  }

  if (executions.length === 0) {
    return <EmptyState>No trades logged yet. Add your first buy above.</EmptyState>;
  }

  const executionsById = new Map(executions.map((e) => [e.id, e]));
  const rows = buildTradeLog(executions, closedLots, openLots, unmatchedSells);

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-panel">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Status</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Symbol</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Buy date</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Buy price</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Sell date</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Sell price</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Qty</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Fees</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Return</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Days</th>
            <th className="whitespace-nowrap px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {rows.flatMap((row) => {
            if (row.kind === "completed") {
              const lot = row.closedLot;
              const key = `${lot.buyExecutionId}:${lot.sellExecutionId}:${lot.qty}:${lot.sellDate}`;
              const expanded = detailsKey === key;
              const buyExecution = executionsById.get(lot.buyExecutionId);
              const sellExecution = executionsById.get(lot.sellExecutionId);

              const summaryRow = (
                <tr key={key} className="border-b border-border/60">
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <Chip variant="green">Completed</Chip>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{lot.symbol}</td>
                  <td className="whitespace-nowrap px-3 py-2.5">{lot.buyDate}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney(market, lot.buyPrice)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5">{lot.sellDate}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney(market, lot.sellPrice)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">{fmtQty(lot.qty)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">
                    {lot.fees > 0 ? formatMoney(market, lot.fees) : "—"}
                  </td>
                  <td className={`whitespace-nowrap px-3 py-2.5 text-right ${colorForSigned(lot.pnlAbs)}`}>
                    {formatMoney(market, lot.pnlAbs)} <span className="text-xs">({formatPct(lot.pnlPct)})</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">{lot.holdingDays}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setDetailsKey(expanded ? null : key)}
                      className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
                    >
                      {expanded ? "Hide" : "Details"}
                    </button>
                  </td>
                </tr>
              );

              if (!expanded) return [summaryRow];
              return [
                summaryRow,
                ...(buyExecution ? executionRows(buyExecution, { withSell: false }) : []),
                ...(sellExecution ? executionRows(sellExecution, { withSell: false }) : []),
              ];
            }

            if (row.kind === "open") {
              return executionRows(row.execution, { withSell: true });
            }

            // row.kind === "unmatched_sell"
            const rowsOut = [
              <tr key={row.execution.id} className="border-b border-border/60">
                <td className="whitespace-nowrap px-3 py-2.5">
                  <Chip variant="red">Unmatched</Chip>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{row.execution.symbol}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-muted">—</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">—</td>
                <td className="whitespace-nowrap px-3 py-2.5">{row.execution.date}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  {formatMoney(market, row.execution.price)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">{fmtQty(row.unmatchedQty)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">
                  {row.execution.fees > 0 ? formatMoney(market, row.execution.fees) : "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">—</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">—</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(editingId === row.execution.id ? null : row.execution.id)}
                      className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(row.execution.id)}
                      className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>,
            ];
            if (editingId === row.execution.id) {
              rowsOut.push(
                <tr key={`${row.execution.id}-edit`} className="border-b border-border/60">
                  <td colSpan={COLUMN_COUNT} className="px-3 py-2.5">
                    <EditExecutionForm execution={row.execution} onDone={() => setEditingId(null)} />
                  </td>
                </tr>,
              );
            }
            return rowsOut;
          })}
        </tbody>
      </table>
      <p className="px-3 py-2.5 text-xs text-muted">
        A fully-closed trade shows once, as Completed, with the return you made and how many days you held it -
        click Details to edit or delete the underlying buy/sell. An Unmatched sell means more was sold than was
        ever bought - check for a missing or wrong buy entry.
      </p>
    </div>
  );
}
