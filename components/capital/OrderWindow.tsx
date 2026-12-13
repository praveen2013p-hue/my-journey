"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FormSheet } from "@/components/mobile/FormSheet";
import type { Market } from "@/lib/db/schema-types";
import { formatPct, formatPrice } from "@/lib/format-money";
import { formatDecimalForInput, reformatDecimalWithCaret } from "@/lib/indian-number";
import { guessProviderSymbol } from "@/lib/live-pnl";
import { quoteKey, useLiveQuotes } from "@/lib/use-quotes";
import "./trades.css";

type Side = "buy" | "sell";

/** Today's date where you are (not UTC), as YYYY-MM-DD for the date box. */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function roundTo(n: number, step: number): number {
  const decimals = (String(step).split(".")[1] ?? "").length;
  return Number((Math.round(n / step) * step).toFixed(decimals));
}

/**
 * Number box with live digit grouping (Indian 1,23,456.75 on the India
 * page, 123,456.75 on the US page), optional - / + steppers either side,
 * and the phone's decimal keypad. Blurred in privacy mode unless you are
 * typing in it.
 */
function NumberBox({
  id,
  label,
  market,
  value,
  onChange,
  step,
  maxDecimals = 2,
  prefix,
  big = false,
  invalid = false,
  placeholder,
}: {
  id: string;
  label: string;
  market: Market;
  value: number | null;
  onChange: (v: number | null) => void;
  /** Show - / + buttons that move the value by this much. */
  step?: number;
  maxDecimals?: number;
  prefix?: string;
  big?: boolean;
  invalid?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const [text, setText] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current !== null && el && document.activeElement === el) {
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  function bump(dir: 1 | -1) {
    if (!step) return;
    const next = roundTo(Math.max(0, (value ?? 0) + dir * step), step);
    setText(null);
    onChange(next > 0 ? next : null);
  }

  return (
    <div className={`ow-box ${big ? "ow-box-big" : ""} ${invalid ? "ow-box-bad" : ""}`} data-privacy-blur>
      {step !== undefined && (
        <button type="button" className="ow-step" aria-label={`${label}: less`} onClick={() => bump(-1)} tabIndex={-1}>
          −
        </button>
      )}
      {prefix && (
        <span aria-hidden className="ow-prefix">
          {prefix}
        </span>
      )}
      <input
        ref={ref}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="next"
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        className="ow-input"
        value={text ?? formatDecimalForInput(value, market, maxDecimals)}
        onFocus={() => setText(formatDecimalForInput(value, market, maxDecimals))}
        onBlur={() => setText(null)}
        onChange={(e) => {
          const r = reformatDecimalWithCaret(e.target.value, e.target.selectionStart ?? e.target.value.length, {
            market,
            maxDecimals,
          });
          caret.current = r.caret;
          setText(r.text);
          onChange(r.value);
        }}
      />
      {step !== undefined && (
        <button type="button" className="ow-step" aria-label={`${label}: more`} onClick={() => bump(1)} tabIndex={-1}>
          +
        </button>
      )}
    </div>
  );
}

/**
 * The Buy / Sell order window (Dec 2026 redesign, broker-style): the stock
 * and its live price at the top, a Buy (blue) / Sell (orange-red) switch
 * that tints the whole window, big quantity and price boxes with steppers,
 * the order value worked out as you type, tag and notes tucked away, and
 * one clear confirm button. Saves exactly what the old form saved
 * (POST /api/trade-executions) - same fields, same checks, no DB change.
 */
export function OrderWindow({
  market,
  initialSide = "buy",
  symbol: initialSymbol = "",
  lockSymbol = false,
  defaultQty,
  maxQty,
  holdings,
  providerSymbol,
  providerSymbols,
  symbolOptions,
  strategyTagNames,
  onClose,
}: {
  market: Market;
  initialSide?: Side;
  symbol?: string;
  /** Opened from a holding's Sell / Close button: the stock can't be changed. */
  lockSymbol?: boolean;
  defaultQty?: number;
  /** Hard cap on a sell (what's still held of that buy/position). */
  maxQty?: number;
  /** Qty held per stock, to show "You hold N" and warn on over-selling. */
  holdings?: Record<string, number>;
  providerSymbol?: string | null;
  /** App symbol -> Yahoo ticker for stocks already mapped. */
  providerSymbols?: Record<string, string | null>;
  symbolOptions?: string[];
  strategyTagNames: string[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [side, setSide] = useState<Side>(initialSide);
  const [symbol, setSymbol] = useState(initialSymbol);
  const [debouncedSymbol, setDebouncedSymbol] = useState(initialSymbol);
  const [qty, setQty] = useState<number | null>(defaultQty ?? null);
  const [price, setPrice] = useState<number | null>(null);
  const [date, setDate] = useState(localToday);
  const [fees, setFees] = useState<number | null>(null);
  const [stopLoss, setStopLoss] = useState<number | null>(null);
  const [tag, setTag] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSymbol(symbol.trim().toUpperCase()), 450);
    return () => clearTimeout(t);
  }, [symbol]);

  const sym = symbol.trim().toUpperCase();
  const ticker = useMemo(() => {
    if (!debouncedSymbol) return null;
    if (debouncedSymbol === initialSymbol.toUpperCase() && providerSymbol) return providerSymbol;
    return providerSymbols?.[debouncedSymbol] ?? guessProviderSymbol(market, debouncedSymbol);
  }, [debouncedSymbol, initialSymbol, providerSymbol, providerSymbols, market]);
  const live = useLiveQuotes(useMemo(() => [{ market, symbol: ticker }], [market, ticker]));
  const quote = ticker ? live.quotes.get(quoteKey(market, ticker)) ?? null : null;
  const ltp = quote && quote.price > 0 ? quote.price : null;
  const dayPct = ltp !== null && quote?.previousClose ? ((ltp - quote.previousClose) / quote.previousClose) * 100 : null;
  const dayAbs = ltp !== null && quote?.previousClose ? ltp - quote.previousClose : null;

  const held = holdings?.[sym] ?? (lockSymbol ? maxQty : undefined);
  const tick = market === "IN" ? 0.05 : 0.01;
  const value = qty !== null && price !== null ? qty * price : null;
  const charges = fees ?? 0;
  const total = value !== null ? (side === "buy" ? value + charges : value - charges) : null;
  const overSell = side === "sell" && held !== undefined && qty !== null && qty > held + 1e-9;
  const riskPerShare = side === "buy" && price !== null && stopLoss !== null ? price - stopLoss : null;

  const badQty = tried && (qty === null || qty <= 0 || (maxQty !== undefined && qty > maxQty + 1e-9));
  const badPrice = tried && (price === null || price <= 0);
  const badSymbol = tried && !sym;
  const sideWord = side === "buy" ? "Buy" : "Sell";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setError(null);
    setWarning(null);
    if (!date || !sym || qty === null || !(qty > 0) || price === null || !(price > 0)) {
      setError("Fill in date, symbol, quantity and price.");
      return;
    }
    if (maxQty !== undefined && qty > maxQty + 1e-9) {
      setError(`You only hold ${formatDecimalForInput(maxQty, market, 4)} of this - lower the quantity.`);
      return;
    }

    setSubmitting(true);
    try {
      let strategyTagId: string | null = null;
      const strategyName = tag.trim();
      if (strategyName) {
        const tagRes = await fetch("/api/strategy-tags", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: strategyName }),
        });
        if (!tagRes.ok) throw new Error("Couldn't save the strategy tag.");
        strategyTagId = (await tagRes.json()).tag.id;
      }

      const res = await fetch("/api/trade-executions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market,
          date,
          symbol: sym,
          side,
          qty,
          price,
          fees: fees ?? null,
          strategy_tag_id: strategyTagId,
          stop_loss: side === "buy" ? stopLoss : null,
          notes: notes.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save the trade.");
      const resData = await res.json();
      router.refresh();
      if (resData.cashWarning) {
        setSaved(true);
        setWarning("Saved - but this buy takes your cash balance negative. Check your deposits.");
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  const header = (
    <div className="ow-head-inner min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <span className="ow-side-chip">{sideWord}</span>
        <h2 className="min-w-0 truncate text-lg font-bold tracking-wide">{sym || "New order"}</h2>
        <span className="ow-exch">{market === "IN" ? "NSE" : "US"}</span>
      </div>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm" data-privacy-skip>
        {ltp !== null ? (
          <>
            <span className="font-semibold tabular-nums" data-testid="ow-ltp">
              {formatPrice(market, ltp)}
            </span>
            {dayAbs !== null && (
              <span className="tabular-nums opacity-90">
                {dayAbs >= 0 ? "▲" : "▼"} {formatPrice(market, Math.abs(dayAbs)).replace(/^[₹$]/, "")} ({formatPct(dayPct, 2)})
              </span>
            )}
            <span className="text-xs opacity-75">{market === "IN" ? "· ~15 min delayed" : "· live"}</span>
          </>
        ) : (
          <span className="text-xs opacity-80">
            {ticker ? (live.updatedAt ? "No live price for this symbol" : "Getting live price…") : "Type a symbol to see its price"}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <FormSheet
      title={`${sideWord} ${sym}`}
      label={side === "sell" ? "Sell order" : "Buy order"}
      onClose={onClose}
      widthClass="sm:max-w-[460px]"
      panelClassName={`order-window ${side === "buy" ? "ow-buy" : "ow-sell"}`}
      headerClassName="ow-head"
      header={header}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {/* Buy / Sell switch */}
        <div className="ow-switch" role="radiogroup" aria-label="Buy or sell">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={side === s}
              onClick={() => setSide(s)}
              className={`ow-switch-btn ${side === s ? `ow-switch-on ow-switch-${s}` : ""}`}
            >
              {s === "buy" ? "Buy" : "Sell"}
            </button>
          ))}
        </div>

        {!lockSymbol && (
          <div>
            <label htmlFor="ow-symbol" className="ow-label">
              Stock
            </label>
            <input
              id="ow-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder={market === "IN" ? "e.g. RELIANCE" : "e.g. AAPL"}
              list={symbolOptions?.length ? "ow-symbol-options" : undefined}
              aria-invalid={badSymbol || undefined}
              className={`ow-text uppercase ${badSymbol ? "ow-box-bad" : ""}`}
            />
            {symbolOptions && symbolOptions.length > 0 && (
              <datalist id="ow-symbol-options">
                {symbolOptions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="ow-qty" className="ow-label">
              Qty
            </label>
            <NumberBox id="ow-qty" label="Quantity" market={market} value={qty} onChange={setQty} step={1} maxDecimals={4} big invalid={badQty || overSell} placeholder="0" />
            {held !== undefined && side === "sell" && (
              <button type="button" className="ow-hint-btn" onClick={() => setQty(held)}>
                You hold <span data-privacy-blur>{formatDecimalForInput(held, market, 4)}</span> · sell all
              </button>
            )}
          </div>
          <div className="min-w-0">
            <label htmlFor="ow-price" className="ow-label">
              Price
            </label>
            <NumberBox id="ow-price" label="Price" market={market} value={price} onChange={setPrice} step={tick} prefix={market === "IN" ? "₹" : "$"} big invalid={badPrice} placeholder="0.00" />
            {ltp !== null && (
              <button type="button" className="ow-hint-btn" onClick={() => setPrice(ltp)} data-privacy-skip>
                Use live {formatPrice(market, ltp)}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="ow-date" className="ow-label">
              {side === "buy" ? "Buy date" : "Sell date"}
            </label>
            <input id="ow-date" type="date" required value={date} max={localToday()} onChange={(e) => setDate(e.target.value)} className="ow-text" />
          </div>
          <div className="min-w-0">
            <label htmlFor="ow-fees" className="ow-label">
              Charges <span className="normal-case opacity-70">(optional)</span>
            </label>
            <NumberBox id="ow-fees" label="Charges" market={market} value={fees} onChange={setFees} prefix={market === "IN" ? "₹" : "$"} placeholder="0" />
          </div>
        </div>

        {side === "buy" && (
          <div>
            <label htmlFor="ow-sl" className="ow-label">
              Stop loss <span className="normal-case opacity-70">(optional)</span>
            </label>
            <div className="grid grid-cols-2 items-center gap-3">
              <NumberBox id="ow-sl" label="Stop loss" market={market} value={stopLoss} onChange={setStopLoss} step={tick} prefix={market === "IN" ? "₹" : "$"} placeholder="0.00" />
              <span className="text-xs text-muted">
                {riskPerShare !== null && price
                  ? riskPerShare > 0
                    ? `Risk ${formatPct((-riskPerShare / price) * 100, 2)} per share`
                    : "Stop is above the price"
                  : "Used for R-multiple on close"}
              </span>
            </div>
          </div>
        )}

        <details className="ow-more" open={Boolean(tag || notes) || undefined}>
          <summary>
            <span>Tag &amp; notes</span>
            <span className="text-xs font-normal text-muted">{tag || notes ? [tag, notes && "note"].filter(Boolean).join(" · ") : "optional"}</span>
          </summary>
          <div className="flex flex-col gap-3 pt-3">
            <div>
              <label htmlFor="ow-tag" className="ow-label">
                Strategy tag
              </label>
              <input
                id="ow-tag"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                list="ow-tags"
                autoComplete="off"
                placeholder="Pick or type to create"
                className="ow-text"
              />
              <datalist id="ow-tags">
                {strategyTagNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
              {strategyTagNames.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {strategyTagNames.slice(0, 8).map((n) => (
                    <button key={n} type="button" onClick={() => setTag(tag === n ? "" : n)} className={`ow-tag ${tag === n ? "ow-tag-on" : ""}`}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="ow-notes" className="ow-label">
                Notes
              </label>
              <textarea id="ow-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Why this trade? Setup, plan, exit idea…" className="ow-text min-h-[64px] py-2" />
            </div>
          </div>
        </details>

        {/* Live order value */}
        <div className="ow-summary" aria-live="polite">
          <div className="flex items-baseline justify-between gap-3">
            <span className="shrink-0 text-muted">Order value</span>
            <span className="tabular-nums">
              {qty !== null && price !== null ? (
                <>
                  <span className="text-xs text-muted" data-privacy-blur>
                    {formatDecimalForInput(qty, market, 4)} × {formatPrice(market, price)} ={" "}
                  </span>
                  <span className="font-semibold whitespace-nowrap">{formatPrice(market, value ?? 0)}</span>
                </>
              ) : (
                "—"
              )}
            </span>
          </div>
          {charges > 0 && (
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-muted">Charges</span>
              <span className="tabular-nums">
                {side === "buy" ? "+" : "−"}
                {formatPrice(market, charges)}
              </span>
            </div>
          )}
          <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-border pt-2">
            <span className="font-semibold">{side === "buy" ? "Cash needed" : "You receive"}</span>
            <span className="ow-total tabular-nums" data-testid="ow-total">
              {total !== null ? formatPrice(market, total) : "—"}
            </span>
          </div>
          {ltp !== null && price !== null && Math.abs(price - ltp) / ltp > 0.1 && (
            <p className="mt-1 text-xs text-warn" data-privacy-skip>
              Price is {formatPct(((price - ltp) / ltp) * 100, 1)} away from the live price - fine for an old trade, just double-check.
            </p>
          )}
          {overSell && !maxQty && <p className="mt-1 text-xs text-warn">That is more than you hold - the extra will show under &ldquo;Needs a fix&rdquo;.</p>}
        </div>

        {error && <p className="text-sm text-neg">{error}</p>}
        {warning && <p className="text-sm text-warn">{warning}</p>}

        <div className="ow-foot">
          {saved ? (
            <button type="button" onClick={onClose} className="ow-confirm">
              Done
            </button>
          ) : (
            <button type="submit" disabled={submitting} className="ow-confirm" data-testid="ow-confirm">
              {submitting ? "Saving…" : `${sideWord}${sym ? ` ${sym}` : ""}`}
            </button>
          )}
          <button type="button" onClick={onClose} className="ow-cancel">
            Cancel
          </button>
        </div>
      </form>
    </FormSheet>
  );
}
