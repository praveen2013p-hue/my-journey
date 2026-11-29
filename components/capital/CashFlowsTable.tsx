"use client";

import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import type { CashFlowRow, CashFlowType } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";

const TYPE_LABELS: Record<CashFlowType, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  dividend: "Dividend",
  fee_other: "Other fee",
};

export function CashFlowsTable({ cashFlows }: { cashFlows: CashFlowRow[] }) {
  const router = useRouter();

  async function handleDelete(id: string) {
    if (!confirm("Delete this entry? This can't be undone.")) return;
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
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Date</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Type</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Amount</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">INR @ rate</th>
            <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Note</th>
            <th className="whitespace-nowrap px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {newestFirst.map((cf) => (
            <tr key={cf.id} className="border-b border-border/60">
              <td className="whitespace-nowrap px-3 py-2.5">{cf.date}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{TYPE_LABELS[cf.type]}</td>
              <td
                className={`whitespace-nowrap px-3 py-2.5 text-right ${cf.type === "withdrawal" || cf.type === "fee_other" ? "text-neg" : "text-pos"}`}
              >
                {cf.type === "withdrawal" || cf.type === "fee_other" ? "-" : "+"}
                {formatMoney("US", cf.amount)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">
                {cf.inr_amount !== null && cf.fx_rate !== null
                  ? `₹${cf.inr_amount.toLocaleString("en-IN")} @ ${cf.fx_rate}`
                  : "—"}
              </td>
              <td className="px-3 py-2.5 text-muted">{cf.note ?? "—"}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => handleDelete(cf.id)}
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
