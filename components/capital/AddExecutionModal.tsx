"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Market } from "@/lib/db/schema-types";

export function AddExecutionModal({
  market,
  strategyTagNames,
  initialSide = "buy",
  buttonLabel = "+ Add trade",
  symbolOptions,
}: {
  market: Market;
  strategyTagNames: string[];
  /** Opens the form pre-set to this side - e.g. a "+ Log sell" button next to the Trades table. */
  initialSide?: "buy" | "sell";
  buttonLabel?: string;
  /** When given, the symbol field offers these as a datalist (e.g. currently-held symbols for a sell-only entry point) instead of free text only. */
  symbolOptions?: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"buy" | "sell">(initialSide);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setWarning(null);
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const symbol = String(data.get("symbol") ?? "").trim().toUpperCase();
    const qty = Number(data.get("qty"));
    const price = Number(data.get("price"));
    const feesRaw = String(data.get("fees") ?? "").trim();
    const stopLossRaw = String(data.get("stop_loss") ?? "").trim();
    const strategyName = String(data.get("strategy_tag") ?? "").trim();

    if (!date || !symbol || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setError("Fill in date, symbol, quantity and price.");
      return;
    }

    setSubmitting(true);
    try {
      let strategyTagId: string | null = null;
      if (strategyName) {
        const tagRes = await fetch("/api/strategy-tags", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: strategyName }),
        });
        if (!tagRes.ok) throw new Error("Couldn't save the strategy tag.");
        const tagData = await tagRes.json();
        strategyTagId = tagData.tag.id;
      }

      const res = await fetch("/api/trade-executions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market,
          date,
          symbol,
          side,
          qty,
          price,
          fees: feesRaw || null,
          strategy_tag_id: strategyTagId,
          stop_loss: side === "buy" ? stopLossRaw || null : null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save the trade.");
      const resData = await res.json();

      if (resData.cashWarning) {
        setWarning("Saved - but this buy takes your cash balance negative. Check your deposits.");
      } else {
        setOpen(false);
      }
      formRef.current?.reset();
      setSide(initialSide);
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
        {buttonLabel}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={side === "sell" ? "Log sell" : "Add trade execution"}
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-panel p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{side === "sell" ? "Log sell" : "Add trade"}</h2>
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
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSide("buy")}
                  className={`min-h-[40px] flex-1 rounded-lg border font-medium ${side === "buy" ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted"}`}
                >
                  Buy
                </button>
                <button
                  type="button"
                  onClick={() => setSide("sell")}
                  className={`min-h-[40px] flex-1 rounded-lg border font-medium ${side === "sell" ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted"}`}
                >
                  Sell
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="symbol" className="mb-1 block text-xs text-muted">
                    Symbol
                  </label>
                  <input
                    id="symbol"
                    name="symbol"
                    required
                    autoComplete="off"
                    placeholder={market === "IN" ? "e.g. RELIANCE" : "e.g. AAPL"}
                    list={symbolOptions ? "capital-symbol-options" : undefined}
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 uppercase text-text"
                  />
                  {symbolOptions && (
                    <datalist id="capital-symbol-options">
                      {symbolOptions.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  )}
                </div>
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qty" className="mb-1 block text-xs text-muted">
                    Quantity
                  </label>
                  <input
                    id="qty"
                    name="qty"
                    type="number"
                    step="any"
                    min="0"
                    required
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                </div>
                <div>
                  <label htmlFor="price" className="mb-1 block text-xs text-muted">
                    {market === "IN" ? "Price (₹)" : "Price ($)"}
                  </label>
                  <input
                    id="price"
                    name="price"
                    type="number"
                    step="any"
                    min="0"
                    required
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fees" className="mb-1 block text-xs text-muted">
                    {market === "IN" ? "Fees (₹, optional)" : "Fees ($, optional)"}
                  </label>
                  <input
                    id="fees"
                    name="fees"
                    type="number"
                    step="any"
                    min="0"
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                </div>
                {side === "buy" && (
                  <div>
                    <label htmlFor="stop_loss" className="mb-1 block text-xs text-muted">
                      Stop loss <span className="text-muted">(optional)</span>
                    </label>
                    <input
                      id="stop_loss"
                      name="stop_loss"
                      type="number"
                      step="any"
                      min="0"
                      className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="strategy_tag" className="mb-1 block text-xs text-muted">
                  Strategy tag <span className="text-muted">(optional)</span>
                </label>
                <input
                  id="strategy_tag"
                  name="strategy_tag"
                  list="capital-strategy-tags"
                  autoComplete="off"
                  placeholder="Pick or type to create"
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
                <datalist id="capital-strategy-tags">
                  {strategyTagNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {error && <p className="text-sm text-neg">{error}</p>}
              {warning && <p className="text-sm text-warn">{warning}</p>}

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
                  {submitting ? "Saving…" : "Save trade"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
