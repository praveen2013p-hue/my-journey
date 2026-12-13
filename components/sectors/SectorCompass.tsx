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

/** One stock: ticker with chart button, its sector, a quiet grade/setup note and RS. */
export function StockLine({ stock, sector }: { stock: SectorStock; sector?: string }) {
  const gradeTone = stock.grade === "A" ? "text-pos" : stock.grade === "B" ? "text-warn" : "text-neg";
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border/50 py-3 last:border-b-0">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <TradingViewLink exchange={stock.exchange} ticker={stock.ticker} />
          {stock.onWatchlist && <span className="text-gold-light" title="On your watchlist" aria-label="On your watchlist">☆</span>}
        </span>
        <span className="truncate text-xs text-muted">
          {[
            sector,
            stock.signal ? (stock.signal === "breakout" ? "Breakout" : "Pullback") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          {stock.grade && (
            <>
              {sector || stock.signal ? " · " : ""}
              Grade <b className={`font-semibold ${gradeTone}`}>{stock.grade}</b>
            </>
          )}
        </span>
      </span>
      <span className={`shrink-0 text-right tabular-nums text-sm font-semibold ${stock.mrs === null ? "text-muted" : stock.mrs > 0 ? "text-pos" : "text-neg"}`}>
        {fmtRs(stock.mrs)}
        <span className="block text-[10.5px] font-normal text-muted">RS</span>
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
 * tap a sector to see its stocks with a chart button each. The best buy
 * list lives on the Leaders tab (SectorLeaders).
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

  const selectedRow = sectors.find((r) => r.sector === selected) ?? null;

  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-7" aria-label="Sector compass">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-semibold">Where each sector stands</h2>
          <p className="mt-1 text-xs text-muted">
            Number = RS vs the market · arrow = rising or falling
            {historyWeeks < 2 ? " (board flag until two weeks are saved)" : " vs last week"}
          </p>
        </div>
        <span className="text-xs text-muted">Tap a sector to see your stocks</span>
      </div>

      <div className={`grid gap-4 sm:grid-cols-2 ${selectedRow ? "items-start" : ""}`}>
        {QUADRANT_ORDER.map((q) => {
          const info = QUADRANT_INFO[q];
          const tone = TONE_CLASSES[info.tone];
          const list = byQuadrant.get(q)!;
          return (
            <div key={q} className={`rounded-xl border p-4 ${tone.box}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`flex items-center gap-2 text-sm font-semibold ${tone.text}`}>
                  <span className={`h-2 w-2 rounded-full ${tone.dot}`} aria-hidden />
                  {info.label}
                </span>
                <span className="text-xs text-muted">{list.length} {list.length === 1 ? "sector" : "sectors"}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">{info.hint}</p>
              {list.length === 0 ? (
                <p className="mt-2 text-xs italic text-muted">None this week</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-2">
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
              {selectedRow?.quadrant === q && (
                // Opens inside its own box, right under the sector tapped, so on a phone it is not three screens away.
                <div ref={detailRef} className="mt-4 scroll-mt-24">
                  <SectorDetail row={selectedRow} onClose={() => setSelected(null)} />
                </div>
              )}
            </div>
          );
        })}
      </div>


    </section>
  );
}
