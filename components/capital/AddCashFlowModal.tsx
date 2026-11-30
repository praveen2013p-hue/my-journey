"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { CashFlowType, Market } from "@/lib/db/schema-types";
import { convertInrToUsd } from "@/lib/capital-fx";

const TYPE_LABELS: Record<CashFlowType, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  dividend: "Dividend",
  fee_other: "Other fee",
};

export function AddCashFlowModal({ market }: { market: Market }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<CashFlowType>("deposit");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [inrText, setInrText] = useState("");
  const [fxText, setFxText] = useState("");
  const [amountText, setAmountText] = useState("");
  const [amountManuallyEdited, setAmountManuallyEdited] = useState(false);

  /** inr_amount/fx_rate auto-fill the USD amount, unless the user has typed into that field directly - always overridable, since deposits don't always convert at a clean rate. */
  function recomputeAmount(nextInrText: string, nextFxText: string) {
    if (amountManuallyEdited) return;
    const inr = Number(nextInrText);
    const fx = Number(nextFxText);
    const usd = nextInrText.trim() !== "" && nextFxText.trim() !== "" ? convertInrToUsd(inr, fx) : null;
    setAmountText(usd !== null ? String(usd) : "");
  }

  function resetForm() {
    setType("deposit");
    setInrText("");
    setFxText("");
    setAmountText("");
    setAmountManuallyEdited(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const amount = Number(data.get("amount"));
    const note = String(data.get("note") ?? "").trim();
    const inrAmount = market === "US" && type === "deposit" && inrText.trim() !== "" ? Number(inrText) : null;
    const fxRate = market === "US" && type === "deposit" && fxText.trim() !== "" ? Number(fxText) : null;

    if (!date || !type || !Number.isFinite(amount) || amount <= 0) {
      setError("Pick a date, type and a positive amount.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/cash-flows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market,
          date,
          type,
          amount,
          inr_amount: inrAmount,
          fx_rate: fxRate,
          note: note || null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save this entry.");
      setOpen(false);
      formRef.current?.reset();
      resetForm();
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
                    value={type}
                    onChange={(e) => setType(e.target.value as CashFlowType)}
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

              {market === "US" && type === "deposit" && (
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-border-strong bg-panel-alt p-3">
                  <div>
                    <label htmlFor="inr_amount" className="mb-1 block text-xs text-muted">
                      INR sent <span className="text-muted">(optional)</span>
                    </label>
                    <input
                      id="inr_amount"
                      name="inr_amount"
                      type="number"
                      step="any"
                      min="0"
                      value={inrText}
                      onChange={(e) => {
                        setInrText(e.target.value);
                        recomputeAmount(e.target.value, fxText);
                      }}
                      placeholder="e.g. 83500"
                      className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                    />
                  </div>
                  <div>
                    <label htmlFor="fx_rate" className="mb-1 block text-xs text-muted">
                      Rate (₹ per $) <span className="text-muted">(optional)</span>
                    </label>
                    <input
                      id="fx_rate"
                      name="fx_rate"
                      type="number"
                      step="any"
                      min="0"
                      value={fxText}
                      onChange={(e) => {
                        setFxText(e.target.value);
                        recomputeAmount(inrText, e.target.value);
                      }}
                      placeholder="e.g. 83.50"
                      className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="amount" className="mb-1 block text-xs text-muted">
                  {market === "IN" ? "Amount (₹)" : "Amount ($)"}
                </label>
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(e.target.value);
                    setAmountManuallyEdited(true);
                  }}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
                {market === "US" && type === "deposit" && (
                  <p className="mt-1 text-xs text-muted">
                    Auto-fills from INR sent ÷ rate - edit directly if your bank charged a different rate.
                  </p>
                )}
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
