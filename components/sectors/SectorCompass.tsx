"use client";

import { useEffect, useRef, useState } from "react";
import { Chip, stageVariant } from "@/components/Chip";
import { TradingViewLink } from "@/components/TradingViewLink";
import { QUADRANT_INFO, QUADRANT_ORDER, type CompassQuadrant, type SectorStock } from "@/lib/sector-compass";
import type { SectorRow } from "@/lib/sectors-page-data";

const STAGE_LABEL: Record<number, string> = { 1: "Base", 2: "Advancing", 3: "Topping", 4: "Declining" };

const TONE_CLASSES: Record<"pos" | "warn" | "neg" | "muted", { box: string; text: string; dot: string }> = {
  pos: { box: "border-pos-border bg-pos-wash/40", text: "text-pos", dot: "bg-pos" },
  warn: { box: "border-warn-border bg-warn-wash/40", text: "text-warn", dot: "bg-warn" },
  neg: { box: "border-neg-border bg-neg-wash/40", text: "text-neg", dot: "bg-neg" },
  muted: { box: "border-border bg-panel-alt/60", text: "text-muted", dot: "bg-muted" },
};

function fmtRs(v: number | null): string {
  if (v === null || Number.isNaN(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

function Arrow({ row }: { row: SectorRow }) {
  const rising = row.rsChg1w !== null && row.rsChg1w !== 0 ? row.rsChg1w > 0 : row.rsUp;
  if (rising === null) return null;
  return (
    <span className={rising ? "text-pos" : "text-neg"} aria-label={rising ? "RS rising" : "RS falling"}>
      {rising ? "▲" : "▼"}
    </span>
  );
}

function StockLine({ stock, sector }: { stock: SectorStock; sector?: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border/60 py-2 last:border-b-0">
      <span className="flex min-w-0 items-center gap-2">
        <TradingViewLink exchange={stock.exchange} ticker={stock.ticker} />
        {sector && <span className="truncate text-xs text-muted">{sector}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        {stock.grade && <Chip variant={stock.grade === "A" ? "green" : stock.grade === "B" ? "amber" : "red"}>Grade {stock.grade}</Chip>}
        {stock.signal && <Chip variant="neutral">{stock.signal === "breakout" ? "Breakout" : "Pullback"}</Chip>}
        {stock.onWatchlist && <Chip variant="gold">Watchlist</Chip>}
        <span className={`tabular-nums font-semibold ${stock.mrs === null ? "text-muted" : stock.mrs > 0 ? "text-pos" : "text-neg"}`}>
          RS {fmtRs(stock.mrs)}
        </span>
      </span>
    </li>
  );
}

function SectorDetail({ row, onClose }: { row: SectorRow; onClose: () => void }) {
  const q = row.quadrant ? QUADRANT_INFO[row.quadrant] : null;
  return (
    <div className="rounded-xl border border-gold-border bg-panel p-4" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-serif text-lg font-semibold">{row.sector}</div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            {q && <Chip variant={q.tone === "pos" ? "green" : q.tone === "neg" ? "red" : "amber"}>{q.label}</Chip>}
            {row.stage && <Chip variant={stageVariant(row.stage)}>Stage {row.stage} · {STAGE_LABEL[row.stage]}</Chip>}
            {row.rank !== null && <Chip variant="neutral">Rank #{row.rank}</Chip>}
          </div>
        </div>
        <button type="button" onClick={onClose} className="mj-press min-h-[36px] rounded-md border border-border-strong px-3 text-xs text-muted hover:text-text">
          Close
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-panel-alt p-2">
          <dt className="text-muted">RS vs market</dt>
          <dd className={`mt-0.5 text-base font-semibold tabular-nums ${row.mrs !== null && row.mrs >= 0 ? "text-pos" : "text-neg"}`}>{fmtRs(row.mrs)} <Arrow row={row} /></dd>
        </div>
        <div className="rounded-lg bg-panel-alt p-2">
          <dt className="text-muted">4-week move</dt>
          <dd className={`mt-0.5 text-base font-semibold tabular-nums ${row.chg4 === null ? "text-muted" : row.chg4 >= 0 ? "text-pos" : "text-neg"}`}>
            {row.chg4 === null ? "—" : `${row.chg4 >= 0 ? "+" : ""}${row.chg4.toFixed(1)}%`}
          </dd>
        </div>
        <div className="rounded-lg bg-panel-alt p-2">
          <dt className="text-muted">Above 30-wk avg</dt>
          <dd className={`mt-0.5 text-base font-semibold tabular-nums ${row.vsMa === null ? "text-muted" : row.vsMa >= 0 ? "text-pos" : "text-neg"}`}>
            {row.vsMa === null ? "—" : `${row.vsMa >= 0 ? "+" : ""}${row.vsMa.toFixed(1)}%`}
          </dd>
        </div>
      </dl>
      <h3 className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Your stocks in this sector</h3>
      {row.myStocks.length === 0 ? (
        <p className="mt-2 text-sm text-muted">None of your scanner alerts (last 8 weeks) or watchlist stocks sit in this sector yet.</p>
      ) : (
        <ul className="mt-1">
          {row.myStocks.map((s) => (
            <StockLine key={s.ticker} stock={s} />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * "Which sectors are strong, which are turning, and which of my stocks
 * sit in them" - four boxes (Leading / Improving / Weakening / Lagging),
 * tap a sector to see its stocks with a chart button each, plus a short
 * list of the best buy candidates: scanner stocks with positive RS that
 * sit in Leading or Improving sectors.
 */
export function SectorCompass({ rows, historyWeeks }: { rows: SectorRow[]; historyWeeks: number }) {
  const sectors = rows.filter((r) => r.kind === "sector" && r.quadrant !== null);
  const [selected, setSelected] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  // On a phone the detail sits below all four boxes; bring it into view.
  useEffect(() => {
    if (selected) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selected]);
  if (sectors.length === 0) return null;

  const byQuadrant = new Map<CompassQuadrant, SectorRow[]>();
  for (const q of QUADRANT_ORDER) byQuadrant.set(q, []);
  for (const r of sectors) byQuadrant.get(r.quadrant!)!.push(r);
  for (const list of byQuadrant.values()) list.sort((a, b) => (b.mrs ?? -Infinity) - (a.mrs ?? -Infinity));

  const strongSectors = sectors.filter((r) => r.quadrant === "leading" || r.quadrant === "improving");
  const seen = new Set<string>();
  const bestBuys: { stock: SectorStock; sector: string }[] = [];
  for (const r of strongSectors) {
    for (const s of r.myStocks) {
      if (!s.fromScanner || s.mrs === null || s.mrs <= 0 || seen.has(s.ticker)) continue;
      seen.add(s.ticker);
      bestBuys.push({ stock: s, sector: r.sector });
    }
  }
  bestBuys.sort((a, b) => (b.stock.mrs ?? 0) - (a.stock.mrs ?? 0));

  const selectedRow = sectors.find((r) => r.sector === selected) ?? null;

  return (
    <section className="mj-wealth-card rounded-2xl border p-4 sm:p-6" aria-label="Sector compass">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Sector compass</h2>
        <span className="text-xs text-muted">Tap a sector to see your stocks in it</span>
      </div>
      <p className="mb-4 text-xs text-muted">
        RS above zero = stronger than the market. Arrow = RS rising or falling
        {historyWeeks < 2 ? " (from the board's own RS-rising flag until two weekly boards are saved)" : " vs last week"}.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {QUADRANT_ORDER.map((q) => {
          const info = QUADRANT_INFO[q];
          const tone = TONE_CLASSES[info.tone];
          const list = byQuadrant.get(q)!;
          return (
            <div key={q} className={`rounded-xl border p-3.5 ${tone.box}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`flex items-center gap-2 text-sm font-semibold ${tone.text}`}>
                  <span className={`h-2 w-2 rounded-full ${tone.dot}`} aria-hidden />
                  {info.label}
                </span>
                <span className="text-xs text-muted">{list.length} {list.length === 1 ? "sector" : "sectors"}</span>
              </div>
              <p className="mt-1 text-xs text-muted">{info.hint}</p>
              {list.length === 0 ? (
                <p className="mt-2 text-xs italic text-muted">None this week</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {list.map((r) => (
                    <li key={r.sector}>
                      <button
                        type="button"
                        onClick={() => setSelected(selected === r.sector ? null : r.sector)}
                        aria-pressed={selected === r.sector}
                        className={`mj-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${selected === r.sector ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong bg-panel text-text hover:border-gold-border"}`}
                      >
                        {r.sector}
                        <span className="tabular-nums text-muted">{fmtRs(r.mrs)}</span>
                        <Arrow row={r} />
                        {r.myStocks.length > 0 && (
                          <span className="rounded-full bg-gold-wash px-1.5 text-[10px] font-semibold text-gold-light" title="Your stocks in this sector">
                            {r.myStocks.length}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {selectedRow && (
        <div ref={detailRef} className="mt-3 scroll-mt-20">
          <SectorDetail row={selectedRow} onClose={() => setSelected(null)} />
        </div>
      )}

      <div className="mt-4 rounded-xl border border-border bg-panel p-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light">Leaders in strong sectors</h3>
        <p className="mt-1 text-xs text-muted">Your scanner stocks with RS above zero that sit in a Leading or Improving sector. Strongest first.</p>
        {bestBuys.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No scanner stock in a Leading or Improving sector right now.</p>
        ) : (
          <ul className="mt-1">
            {bestBuys.slice(0, 10).map(({ stock, sector }) => (
              <StockLine key={stock.ticker} stock={stock} sector={sector} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
