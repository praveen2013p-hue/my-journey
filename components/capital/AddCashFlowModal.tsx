"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { CashFlowType } from "@/lib/db/schema-types";

const TYPE_LABELS: Record<CashFlowType, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  dividend: "Dividend",
  fee_other: "Other fee",
};

export function AddCashFlowModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const type = String(data.get("type") ?? "");
    const amount = Number(data.get("amount"));
    const note = String(data.get("note") ?? "").trim();

    if (!date || !type || !Number.isFinite(amount) || amount <= 0) {
      setError("Pick a date, type and a positive amount.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/cash-flows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, type, amount, note: note || null }),
      });
      if (!res.ok) throw new Error("Couldn't save this entry.");
      setOpen(false);
      formRef.current?.reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
      >
        + Add deposit/withdrawal
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add deposit or withdrawal"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-panel p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Add cash movement</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text"
              >
                ✕
              </button>
            </div>

            <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="date" className="mb-1 block text-xs text-muted">
                    Date
                  </label>
                  <input
                    id="date"
                    name="date"
                    type="date"
                    required
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                </div>
                <div>
                  <label htmlFor="type" className="mb-1 block text-xs text-muted">
                    Type
                  </label>
                  <select
                    id="type"
                    name="type"
                    defaultValue="deposit"
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  >
                    {(Object.keys(TYPE_LABELS) as CashFlowType[]).map((t) => (
                      <option key={t} value={t}>
                        {TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="amount" className="mb-1 block text-xs text-muted">
                  Amount ($)
                </label>
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  step="any"
                  min="0"
                  required
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
              </div>

              <div>
                <label htmlFor="note" className="mb-1 block text-xs text-muted">
                  Note <span className="text-muted">(optional)</span>
                </label>
                <input
                  id="note"
                  name="note"
                  maxLength={200}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
              </div>

              {error && <p className="text-sm text-neg">{error}</p>}

              <div className="mt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
                >
                  {submitting ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
