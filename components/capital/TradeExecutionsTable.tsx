"use client";

import { useRouter } from "next/navigation";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { TradeExecutionRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";

function fmtQty(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

export function TradeExecutionsTable({ executions }: { executions: TradeExecutionRow[] }) {
  const router = useRouter();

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
          {newestFirst.map((exec) => (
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
                <button
                  type="button"
                  onClick={() => handleDelete(exec.id)}
                  className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
