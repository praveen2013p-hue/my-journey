"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import "@/components/nps/nps.css";
import "./trades.css";
import { buildTradeLog, splitTradeLog } from "@/lib/capital-ledger";
import type { Market, TradeExecutionRow } from "@/lib/db/schema-types";
import type { ClosedLot, OpenLot, UnmatchedSell } from "@/lib/fifo";
import { daysBetween } from "@/lib/trade-stats";
import { colorForSigned, formatMoney, formatPct, formatPrice } from "@/lib/format-money";
import { OrderWindow } from "./OrderWindow";
import { LiveStatus } from "./LiveStatus";
import { liveLot, summariseLive } from "@/lib/live-pnl";
import { quoteKey, useLiveQuotes } from "@/lib/use-quotes";
import { StockName } from "@/components/chart/StockChart";
import { undoableDelete } from "@/lib/toast";

/** Column counts per tab - used for full-width rows (forms, details). */
const OPEN_COLS = 11; // Symbol | Bought | Qty held | Buy price | Live price | Invested | Value now | P&L | Today | Days held | actions
const COMPLETED_COLS = 10; // Symbol | Bought | Buy price | Sold | Sell price | Qty | Fees | Return | Days | actions
const FIX_COLS = 6; // Symbol | Sold | Sell price | Qty not matched | Fees | actions

type TabId = "open" | "completed" | "fix";

const TH = "whitespace-nowrap px-3 py-2.5 font-semibold";
const TD = "whitespace-nowrap px-3 py-2.5";
/** Symbol column stays put while the rest of the row scrolls sideways on a phone. */
const STICKY = "sticky left-0 z-[1] bg-panel";
const BTN = "rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel";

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
      <label className="text-[11px] text-muted">
        Date
        <input
          type="date"
          name="date"
          required
          defaultValue={execution.date}
          className="mt-0.5 block min-h-[36px] w-36 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[11px] text-muted">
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
      <label className="text-[11px] text-muted">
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
      <label className="text-[11px] text-muted">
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
        <label className="text-[11px] text-muted">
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

function Stat({ label, value, tone, hint }: { label: string; value: ReactNode; tone?: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-panel-alt px-2.5 py-2 sm:px-3">
      <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className={`mt-0.5 break-words text-sm font-semibold tabular-nums sm:text-base ${tone ?? "text-text"}`}>{value}</div>
      {hint && <div className="truncate text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

export function TradeExecutionsTable({
  market,
  executions,
  closedLots,
  openLots,
  unmatchedSells,
  providerSymbols = {},
  strategyTagNames = [],
}: {
  market: Market;
  executions: TradeExecutionRow[];
  closedLots: ClosedLot[];
  openLots: OpenLot[];
  unmatchedSells: UnmatchedSell[];
  /** App symbol -> Yahoo ticker, for the live price of each open trade. */
  providerSymbols?: Record<string, string | null>;
  strategyTagNames?: string[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);
  const [detailsKey, setDetailsKey] = useState<string | null>(null);
  const [chosenTab, setChosenTab] = useState<TabId | null>(null);
  const live = useLiveQuotes(
    useMemo(
      () =>
        Array.from(new Set(openLots.map((l) => l.symbol))).map((sym) => ({
          market,
          symbol: providerSymbols[sym] ?? null,
        })),
      [openLots, providerSymbols, market],
    ),
  );

  async function handleDelete(id: string) {
    if (!(await undoableDelete("Deleting this execution. Matching will be recalculated"))) return;
    await fetch(`/api/trade-executions/${id}`, { method: "DELETE" });
    router.refresh();
  }

  if (executions.length === 0) {
    return <EmptyState>No trades logged yet. Add your first buy above.</EmptyState>;
  }

  const executionsById = new Map(executions.map((e) => [e.id, e]));
  const tabs = splitTradeLog(buildTradeLog(executions, closedLots, openLots, unmatchedSells));
  const today = new Date().toISOString().slice(0, 10);
  const quoteFor = (symbol: string) => {
    const ps = providerSymbols[symbol];
    return ps ? live.quotes.get(quoteKey(market, ps)) ?? null : null;
  };
  const openLive = tabs.open.map(({ execution, remainingQty }) =>
    liveLot(
      { symbol: execution.symbol, buyDate: execution.date, buyPrice: execution.price, qty: remainingQty },
      quoteFor(execution.symbol),
      today,
    ),
  );
  const liveSum = summariseLive(openLive);
  const anyStale = tabs.open.some((r) => quoteFor(r.execution.symbol)?.stale);
  const sellingRow = sellingId ? tabs.open.find((r) => r.execution.id === sellingId) : undefined;

  const tabList: Array<{ id: TabId; label: string; short: string; emoji: string; count: number }> = [
    { id: "open", label: "Open positions", short: "Open", emoji: "📂", count: tabs.open.length },
    { id: "completed", label: "Completed trades", short: "Completed", emoji: "✅", count: tabs.completed.length },
    ...(tabs.unmatched.length > 0
      ? [{ id: "fix" as const, label: "Needs a fix", short: "Fix", emoji: "⚠️", count: tabs.unmatched.length }]
      : []),
  ];
  // Default: Open if anything is still held, else Completed. A chosen tab that
  // disappears (the last unmatched sell got fixed) falls back the same way.
  const fallback: TabId = tabs.open.length > 0 || tabs.completed.length === 0 ? "open" : "completed";
  const active: TabId = chosenTab && tabList.some((t) => t.id === chosenTab) ? chosenTab : fallback;
  const activeIndex = tabList.findIndex((t) => t.id === active);

  function choose(id: TabId) {
    setChosenTab(id);
    setEditingId(null);
    setSellingId(null);
    setDetailsKey(null);
  }

  function onTabKey(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : tabList.length - 1)) % tabList.length;
    choose(tabList[next].id);
    document.getElementById(`trades-tab-${tabList[next].id}`)?.focus();
  }

  function editRow(execution: TradeExecutionRow, cols: number) {
    return (
      <tr key={`${execution.id}-edit`} className="border-b border-border/60">
        <td colSpan={cols} className="px-3 py-2.5">
          <EditExecutionForm execution={execution} onDone={() => setEditingId(null)} />
        </td>
      </tr>
    );
  }

  function editDeleteButtons(execution: TradeExecutionRow) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setSellingId(null);
            setEditingId(editingId === execution.id ? null : execution.id);
          }}
          className={BTN}
        >
          Edit
        </button>
        <button type="button" onClick={() => handleDelete(execution.id)} className={`${BTN} text-neg`}>
          Delete
        </button>
      </>
    );
  }

  /** A completed trade's underlying buy or sell, shown under Details. */
  function underlyingLine(execution: TradeExecutionRow) {
    const isBuy = execution.side === "buy";
    return (
      <div key={execution.id} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <Chip variant={isBuy ? "green" : "red"}>{isBuy ? "Buy" : "Sell"}</Chip>
          <span className="text-muted">{execution.date}</span>
          <span className="tabular-nums">
            {fmtQty(execution.qty)} @ {formatMoney(market, execution.price)}
          </span>
          {execution.fees > 0 && (
            <span className="text-xs text-muted">fees {formatMoney(market, execution.fees)}</span>
          )}
          <span className="ml-auto flex gap-2">{editDeleteButtons(execution)}</span>
        </div>
        {editingId === execution.id && <EditExecutionForm execution={execution} onDone={() => setEditingId(null)} />}
      </div>
    );
  }

  const openTable = (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-border text-xs text-muted">
          <th scope="col" className={`${TH} ${STICKY} text-left`}>Symbol</th>
          <th scope="col" className={`${TH} text-left`}>Bought on</th>
          <th scope="col" className={`${TH} text-right`}>Qty held</th>
          <th scope="col" className={`${TH} text-right`}>Buy price</th>
          <th scope="col" className={`${TH} text-right`}>Live price</th>
          <th scope="col" className={`${TH} text-right`}>Invested</th>
          <th scope="col" className={`${TH} text-right`}>Value now</th>
          <th scope="col" className={`${TH} text-right`}>P&amp;L</th>
          <th scope="col" className={`${TH} text-right`}>Today</th>
          <th scope="col" className={`${TH} text-right`}>Days held</th>
          <th scope="col" className={TH} />
        </tr>
      </thead>
      <tbody>
        {tabs.open.flatMap(({ execution, remainingQty }, i) => {
          const partSold = remainingQty < execution.qty;
          const lv = openLive[i];
          const out = [
            <tr key={execution.id} className="border-b border-border/60">
              <td className={`${TD} ${STICKY} font-semibold`}>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden="true" />
                  <StockName market={market} symbol={execution.symbol} />
                </span>
              </td>
              <td className={TD}>{execution.date}</td>
              <td className={`${TD} text-right tabular-nums`}>
                {fmtQty(remainingQty)}
                {partSold && <span className="ml-1 text-xs text-muted">of {fmtQty(execution.qty)}</span>}
              </td>
              <td className={`${TD} text-right tabular-nums`}>{formatPrice(market, execution.price)}</td>
              <td className={`${TD} text-right tabular-nums`} data-privacy-skip title="Live price (Yahoo, about 15 minutes delayed)">
                {lv.ltp !== null ? (
                  <span className="font-semibold">{formatPrice(market, lv.ltp)}</span>
                ) : (
                  <span className="text-muted" title="No price yet for this stock">—</span>
                )}
              </td>
              <td className={`${TD} text-right tabular-nums`}>{formatMoney(market, lv.invested)}</td>
              <td className={`${TD} text-right tabular-nums`}>{lv.currentValue !== null ? formatMoney(market, lv.currentValue) : "—"}</td>
              <td className={`${TD} text-right tabular-nums ${colorForSigned(lv.pnl)}`} data-testid="open-pnl">
                {lv.pnl !== null ? (
                  <>
                    <span className="font-semibold">{formatMoney(market, lv.pnl)}</span>{" "}
                    <span className="text-xs">({formatPct(lv.pnlPct, 2)})</span>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className={`${TD} text-right tabular-nums ${colorForSigned(lv.dayChange)}`}>
                {lv.dayChange !== null ? (
                  <>
                    {formatMoney(market, lv.dayChange)} <span className="text-xs">({formatPct(lv.dayChangePct, 2)})</span>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className={`${TD} text-right`}>{daysBetween(execution.date, today)}</td>
              <td className={`${TD} text-right`}>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setSellingId(sellingId === execution.id ? null : execution.id);
                    }}
                    className={`${BTN} border-gold-border text-gold-light`}
                  >
                    Sell
                  </button>
                  {editDeleteButtons(execution)}
                </div>
              </td>
            </tr>,
          ];
          if (editingId === execution.id) out.push(editRow(execution, OPEN_COLS));
          return out;
        })}
      </tbody>
    </table>
  );

  const completedTable = (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-border text-xs text-muted">
          <th scope="col" className={`${TH} ${STICKY} text-left`}>Symbol</th>
          <th scope="col" className={`${TH} text-left`}>Bought on</th>
          <th scope="col" className={`${TH} text-right`}>Buy price</th>
          <th scope="col" className={`${TH} text-left`}>Sold on</th>
          <th scope="col" className={`${TH} text-right`}>Sell price</th>
          <th scope="col" className={`${TH} text-right`}>Qty</th>
          <th scope="col" className={`${TH} text-right`}>Fees</th>
          <th scope="col" className={`${TH} text-right`}>Return</th>
          <th scope="col" className={`${TH} text-right`}>Days</th>
          <th scope="col" className={TH} />
        </tr>
      </thead>
      <tbody>
        {tabs.completed.flatMap(({ closedLot: lot }) => {
          const key = `${lot.buyExecutionId}:${lot.sellExecutionId}:${lot.qty}:${lot.sellDate}`;
          const expanded = detailsKey === key;
          const buyExecution = executionsById.get(lot.buyExecutionId);
          const sellExecution = executionsById.get(lot.sellExecutionId);
          const out = [
            <tr key={key} className="border-b border-border/60">
              <td className={`${TD} ${STICKY} font-semibold`}>
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${lot.pnlAbs >= 0 ? "bg-pos" : "bg-neg"}`}
                    aria-hidden="true"
                  />
                  <StockName market={market} symbol={lot.symbol} />
                </span>
              </td>
              <td className={TD}>{lot.buyDate}</td>
              <td className={`${TD} text-right tabular-nums`}>{formatPrice(market, lot.buyPrice)}</td>
              <td className={TD}>{lot.sellDate}</td>
              <td className={`${TD} text-right tabular-nums`}>{formatPrice(market, lot.sellPrice)}</td>
              <td className={`${TD} text-right tabular-nums`}>{fmtQty(lot.qty)}</td>
              <td className={`${TD} text-right text-muted`}>{lot.fees > 0 ? formatMoney(market, lot.fees) : "—"}</td>
              <td className={`${TD} text-right ${colorForSigned(lot.pnlAbs)}`}>
                <span className="font-semibold">{formatMoney(market, lot.pnlAbs)}</span>{" "}
                <span className="text-xs">({formatPct(lot.pnlPct, 2)})</span>
              </td>
              <td className={`${TD} text-right`}>{lot.holdingDays}</td>
              <td className={`${TD} text-right`}>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setDetailsKey(expanded ? null : key);
                  }}
                  className={BTN}
                >
                  {expanded ? "Hide" : "Details"}
                </button>
              </td>
            </tr>,
          ];
          if (expanded) {
            out.push(
              <tr key={`${key}-details`} className="border-b border-border/60 bg-panel-alt/40">
                <td colSpan={COMPLETED_COLS} className="px-3 py-3">
                  <div className="flex max-w-3xl flex-col gap-3">
                    {buyExecution && underlyingLine(buyExecution)}
                    {sellExecution && underlyingLine(sellExecution)}
                  </div>
                </td>
              </tr>,
            );
          }
          return out;
        })}
      </tbody>
    </table>
  );

  const fixTable = (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-border text-xs text-muted">
          <th scope="col" className={`${TH} ${STICKY} text-left`}>Symbol</th>
          <th scope="col" className={`${TH} text-left`}>Sold on</th>
          <th scope="col" className={`${TH} text-right`}>Sell price</th>
          <th scope="col" className={`${TH} text-right`}>Qty not matched</th>
          <th scope="col" className={`${TH} text-right`}>Fees</th>
          <th scope="col" className={TH} />
        </tr>
      </thead>
      <tbody>
        {tabs.unmatched.flatMap(({ execution, unmatchedQty }) => {
          const out = [
            <tr key={execution.id} className="border-b border-border/60">
              <td className={`${TD} ${STICKY} font-semibold`}>
                <StockName market={market} symbol={execution.symbol} />
              </td>
              <td className={TD}>{execution.date}</td>
              <td className={`${TD} text-right`}>{formatMoney(market, execution.price)}</td>
              <td className={`${TD} text-right tabular-nums`}>{fmtQty(unmatchedQty)}</td>
              <td className={`${TD} text-right text-muted`}>
                {execution.fees > 0 ? formatMoney(market, execution.fees) : "—"}
              </td>
              <td className={`${TD} text-right`}>
                <div className="flex justify-end gap-2">{editDeleteButtons(execution)}</div>
              </td>
            </tr>,
          ];
          if (editingId === execution.id) out.push(editRow(execution, FIX_COLS));
          return out;
        })}
      </tbody>
    </table>
  );

  const { openSummary: os, completedSummary: cs } = tabs;
  const completedCost = tabs.completed.reduce((sum, r) => sum + r.closedLot.buyPrice * r.closedLot.qty, 0);
  const realisedPct = completedCost > 0 ? (cs.realisedPnl / completedCost) * 100 : null;

  return (
    <div className="flex flex-col gap-3">
      {sellingRow && (
        <OrderWindow
          market={market}
          initialSide="sell"
          lockSymbol
          symbol={sellingRow.execution.symbol}
          defaultQty={sellingRow.remainingQty}
          maxQty={sellingRow.remainingQty}
          providerSymbol={providerSymbols[sellingRow.execution.symbol] ?? null}
          strategyTagNames={strategyTagNames}
          onClose={() => setSellingId(null)}
        />
      )}
      <div
        role="tablist"
        aria-label="Trades"
        className="nps-tabs"
        style={{ "--nps-tab-count": tabList.length, "--nps-tab-index": activeIndex } as CSSProperties}
      >
        <span className="nps-tab-pill" aria-hidden="true" />
        {tabList.map((t, i) => (
          <button
            key={t.id}
            role="tab"
            id={`trades-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`trades-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => choose(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
            className="nps-tab trades-tab"
          >
            <span className="nps-tab-emoji" aria-hidden="true">
              {t.emoji}
            </span>
            <span className="truncate">
              <span className="sm:hidden">{t.short}</span>
              <span className="max-sm:hidden">{t.label}</span>
            </span>
            <span className="rounded-full border border-border-strong bg-panel px-1.5 text-[11px] tabular-nums text-muted">
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`trades-panel-${active}`} aria-labelledby={`trades-tab-${active}`} className="nps-panel flex flex-col gap-3" key={active}>
        {active === "open" && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat
                label="Invested"
                value={formatMoney(market, os.invested)}
                hint={`${os.positions} position${os.positions === 1 ? "" : "s"} · ${os.symbols} stock${os.symbols === 1 ? "" : "s"}`}
              />
              <Stat
                label="Value now"
                value={liveSum.currentValue !== null ? formatMoney(market, liveSum.currentValue) : "—"}
                hint={
                  liveSum.priced < liveSum.total
                    ? `${liveSum.priced} of ${liveSum.total} priced`
                    : "at live price"
                }
              />
              <Stat
                label="Unrealised P&L"
                tone={colorForSigned(liveSum.pnl)}
                value={
                  liveSum.pnl !== null ? (
                    <span data-testid="open-total-pnl">
                      {formatMoney(market, liveSum.pnl)}{" "}
                      <span className="text-xs font-medium">({formatPct(liveSum.pnlPct, 2)})</span>
                    </span>
                  ) : (
                    "—"
                  )
                }
                hint="before charges"
              />
              <Stat
                label="Today"
                tone={colorForSigned(liveSum.dayChange)}
                value={
                  liveSum.dayChange !== null ? (
                    <span>
                      {formatMoney(market, liveSum.dayChange)}{" "}
                      <span className="text-xs font-medium">({formatPct(liveSum.dayChangePct, 2)})</span>
                    </span>
                  ) : (
                    "—"
                  )
                }
                hint="day's change"
              />
            </div>
            <LiveStatus market={market} updatedAt={live.updatedAt} refreshing={live.refreshing} stale={anyStale} onRefresh={live.refresh} />
          </>
        )}
        {active === "completed" && (
          <div className="grid grid-cols-2 gap-2">
            <Stat
              label="Realised"
              value={formatMoney(market, cs.realisedPnl)}
              tone={colorForSigned(cs.realisedPnl)}
              hint={`${cs.trades} trade${cs.trades === 1 ? "" : "s"}${realisedPct !== null ? ` · ${formatPct(realisedPct, 2)} on cost` : ""}`}
            />
            <Stat
              label="Avg return"
              value={
                cs.avgReturnPct === null ? (
                  "—"
                ) : (
                  <span data-testid="avg-return">
                    {formatPct(cs.avgReturnPct)}
                    <span className="font-normal text-muted"> in {cs.avgDays} day{cs.avgDays === 1 ? "" : "s"}</span>
                  </span>
                )
              }
              tone={colorForSigned(cs.avgReturnPct)}
              hint="per trade"
            />
          </div>
        )}

        {(active === "open" && tabs.open.length === 0) || (active === "completed" && tabs.completed.length === 0) ? (
          <EmptyState>
            {active === "open"
              ? "Nothing open right now - every buy has been sold. Your closed trades are in Completed trades."
              : "No completed trades yet. Once you sell a position it moves here with its return."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-panel">
            {active === "open" ? openTable : active === "completed" ? completedTable : fixTable}
          </div>
        )}

        <p className="px-1 text-xs text-muted">
          {active === "open" &&
            "Buys you still hold. If you sold part of a buy, only what's left shows here (\"of\" = the original qty); the sold part is in Completed trades. Sells match your oldest buy first (FIFO)."}
          {active === "completed" &&
            "Fully closed trades with the return you made and how many days you held them. Tap Details to edit or delete the underlying buy and sell."}
          {active === "fix" &&
            "More was sold than was ever bought for these - check for a missing or wrong buy entry, then fix or delete the sell."}
        </p>
      </div>
    </div>
  );
}
