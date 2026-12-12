"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Market } from "@/lib/db/schema-types";

/**
 * Logs a sell for a known symbol, inline (no modal) - shared by Positions'
 * "Close" action (direct ask) and the Trades table's per-row "Sell" action
 * (direct ask: "a sell button of the individual trades which i am taking").
 * `maxQty` caps the quantity when the caller knows the true remaining open
 * qty (Positions does, from FIFO); omit it when it isn't known precisely
 * (a single buy execution row can't know how much of itself is still open
 * without re-running FIFO) - the input still defaults to `defaultQty` either way.
 */
export function InlineSellForm({
  market,
  symbol,
  defaultQty,
  maxQty,
  onDone,
}: {
  market: Market;
  symbol: string;
  defaultQty: number;
  maxQty?: number;
  onDone: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const qty = Number(data.get("qty"));
    const price = Number(data.get("price"));
    const feesRaw = String(data.get("fees") ?? "").trim();

    if (!date || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setError("Enter a valid date, quantity and price.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/trade-executions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ market, date, symbol, side: "sell", qty, price, fees: feesRaw || null }),
      });
      if (!res.ok) throw new Error("Couldn't save the sell.");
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
        Sell date
        <input
          type="date"
          name="date"
          required
          className="mt-0.5 block min-h-[36px] w-36 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[11px] text-muted">
        Qty
        <input
          type="number"
          step="any"
          min="0"
          max={maxQty}
          name="qty"
          required
          defaultValue={defaultQty}
          className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[11px] text-muted">
        Sell price
        <input
          type="number"
          step="any"
          min="0"
          name="price"
          required
          className="mt-0.5 block min-h-[36px] w-24 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[11px] text-muted">
        Fees
        <input
          type="number"
          step="any"
          min="0"
          name="fees"
          className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <button
        type="submit"
        disabled={submitting}
        className="min-h-[36px] rounded-md border border-gold bg-gold px-2.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
      >
        {submitting ? "Saving…" : "Confirm sell"}
      </button>
      <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
        Cancel
      </button>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}
