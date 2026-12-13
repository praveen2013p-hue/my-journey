"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Chip, stageVariant, type ChipVariant } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import { ScrollHint } from "@/components/ScrollHint";
import type { Market } from "@/lib/db/schema-types";
import { colorForSigned } from "@/lib/format-money";
import type { SectorRow } from "@/lib/sectors-page-data";
import { ConstituentsPanel } from "./ConstituentsPanel";
import { Sparkline } from "./Sparkline";

type Period = "4W" | "13W" | "26W" | "52W";
type View = "simple" | "detailed";

function fmtPct(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}%`;
}

function fmtNum(value: number | null, digits = 1): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(digits)}`;
}

function colorForRatio(ratio: number | null): string {
  if (ratio === null) return "text-muted";
  if (ratio >= 1.5) return "text-pos";
  if (ratio >= 1.0) return "text-warn";
  return "text-neg";
}

/** RS Rank History pill colour: the 1-99 percentile split into even thirds (DECISIONS.md). */
function rsRankPillVariant(pct: number | null): ChipVariant {
  if (pct === null) return "neutral";
  if (pct >= 67) return "green";
  if (pct <= 33) return "red";
  return "amber";
}

const PERIOD_DELTA: Record<Period, (r: SectorRow) => number | null> = {
  "4W": (r) => r.delta4,
  "13W": (r) => r.delta13,
  "26W": (r) => r.delta26,
  "52W": (r) => r.delta52,
};

interface Column {
  id: string;
  label: ReactNode;
  /** Plain text of the label, for aria and the "hidden" note. */
  name: string;
  align?: "left" | "right" | "center";
  /** Sort value; sortable when set. */
  sort?: (r: SectorRow) => number | string;
  /** Only in the detailed view. */
  detailed?: boolean;
  /** Whether a row has a real value here; a column with none on any row is left out. */
  has?: (r: SectorRow) => boolean;
  cell: (r: SectorRow) => ReactNode;
  cellClass?: (r: SectorRow) => string;
}

const nn = (v: number | null | undefined) => v !== null && v !== undefined && !Number.isNaN(v);

function buildColumns(period: Period, showRsRankHistory: boolean): Column[] {
  const cols: Column[] = [
    { id: "rank", label: "#", name: "Rank", sort: (r) => r.rank ?? Infinity, cell: (r) => r.rank ?? "—", cellClass: () => "tabular-nums text-muted" },
    {
      id: "sector",
      label: "Sector",
      name: "Sector",
      sort: (r) => r.sector,
      cell: (r) => (
        <>
          {r.isFocus && (
            <span className="mr-1.5 text-gold-light" title="Focus sector">
              ★
            </span>
          )}
          {r.sector}
        </>
      ),
      cellClass: () => "font-medium",
    },
    {
      id: "stage",
      label: "Stage",
      name: "Stage",
      has: (r) => r.stage !== null,
      cell: (r) => (r.stage ? <Chip variant={stageVariant(r.stage)}>Stage {r.stage}</Chip> : <span className="text-muted">—</span>),
    },
    {
      id: "mrs",
      label: "RS vs market",
      name: "RS vs market",
      align: "right",
      sort: (r) => r.mrs ?? -Infinity,
      has: (r) => nn(r.mrs),
      cell: (r) => fmtNum(r.mrs),
      cellClass: (r) => `tabular-nums font-semibold ${colorForSigned(r.mrs)}`,
    },
    {
      id: "rsChg1w",
      label: "RS change 1W",
      name: "RS change 1W",
      align: "right",
      sort: (r) => r.rsChg1w ?? -Infinity,
      has: (r) => nn(r.rsChg1w),
      cell: (r) => fmtNum(r.rsChg1w),
      cellClass: (r) => `tabular-nums ${colorForSigned(r.rsChg1w)}`,
    },
    {
      id: "rankMove",
      label: "Places moved",
      name: "Places moved",
      align: "right",
      sort: (r) => r.rankMove1w ?? -Infinity,
      has: (r) => nn(r.rankMove1w),
      cell: (r) =>
        r.rankMove1w === null ? (
          <span className="text-muted">—</span>
        ) : r.rankMove1w === 0 ? (
          <span className="text-muted">·</span>
        ) : (
          <span className={r.rankMove1w > 0 ? "text-pos" : "text-neg"}>
            {r.rankMove1w > 0 ? "▲" : "▼"} {Math.abs(r.rankMove1w)}
          </span>
        ),
      cellClass: () => "tabular-nums",
    },
  ];
  if (showRsRankHistory) {
    cols.push({
      id: "rsRankHistory",
      label: (
        <span className="flex flex-col items-center leading-tight">
          <span>RS rank path</span>
          <span className="text-[10.5px] font-normal text-muted">30d → now</span>
        </span>
      ),
      name: "RS rank path",
      align: "center",
      has: (r) => r.rsRankHistory.some((p) => p !== null),
      cell: (r) => (
        <div className="flex items-center justify-center gap-1">
          {(r.rsRankHistory.length === 4 ? r.rsRankHistory : [null, null, null, null]).map((pct, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <span className="text-[10px] text-muted/70">›</span>}
              {pct === null ? (
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-border-strong" title="No reading yet" aria-label="No reading yet" />
              ) : (
                <Chip variant={rsRankPillVariant(pct)}>{pct}</Chip>
              )}
            </span>
          ))}
        </div>
      ),
    });
  }
  cols.push(
    {
      id: "trend",
      label: "13W trend",
      name: "13W trend",
      has: (r) => r.sparkline.length >= 2,
      cell: (r) => <Sparkline values={r.sparkline} />,
    },
    // Detailed view only.
    {
      id: "priceChg1w",
      label: "Price 1W",
      name: "Price 1W",
      align: "right",
      detailed: true,
      has: (r) => nn(r.priceChg1w),
      cell: (r) => fmtPct(r.priceChg1w),
      cellClass: (r) => `tabular-nums ${colorForSigned(r.priceChg1w)}`,
    },
    {
      id: "delta",
      label: `RS Δ ${period}`,
      name: `RS change ${period}`,
      align: "right",
      detailed: true,
      sort: (r) => PERIOD_DELTA[period](r) ?? -Infinity,
      has: (r) => nn(PERIOD_DELTA[period](r)),
      cell: (r) => fmtPct(PERIOD_DELTA[period](r)),
      cellClass: (r) => `tabular-nums ${colorForSigned(PERIOD_DELTA[period](r))}`,
    },
    {
      id: "vsMa",
      label: "vs 30W avg",
      name: "vs 30-week average",
      align: "right",
      detailed: true,
      sort: (r) => r.vsMa ?? -Infinity,
      has: (r) => nn(r.vsMa),
      cell: (r) => fmtPct(r.vsMa),
      cellClass: (r) => `tabular-nums ${colorForSigned(r.vsMa)}`,
    },
    {
      id: "tvRatio",
      label: "Traded value vs 10W",
      name: "Traded value vs 10-week average",
      align: "right",
      detailed: true,
      sort: (r) => r.tradedValue ?? -Infinity,
      has: (r) => nn(r.tvRatio),
      cell: (r) => (r.tvRatio !== null ? `${r.tvRatio.toFixed(1)}×` : "—"),
      cellClass: (r) => `tabular-nums ${colorForRatio(r.tvRatio)}`,
    },
    {
      id: "tvChg1w",
      label: "Traded value 1W",
      name: "Traded value 1W",
      align: "right",
      detailed: true,
      has: (r) => nn(r.tradedValueChg1w),
      cell: (r) => fmtPct(r.tradedValueChg1w),
      cellClass: (r) => `tabular-nums ${colorForSigned(r.tradedValueChg1w)}`,
    },
    {
      id: "breadth",
      label: "Stocks RS > 0",
      name: "Stocks with RS above 0",
      align: "right",
      detailed: true,
      sort: (r) => (r.totalStocks ? (r.rsAbove0 ?? 0) / r.totalStocks : -Infinity),
      has: (r) => r.totalStocks !== null,
      cell: (r) =>
        r.totalStocks === null ? (
          <span className="text-muted">—</span>
        ) : (
          <span className={r.rsAbove0 === r.totalStocks ? "text-pos" : r.rsAbove0 === 0 ? "text-neg" : ""}>
            {r.rsAbove0}/{r.totalStocks}
          </span>
        ),
      cellClass: () => "tabular-nums",
    },
    {
      id: "triggers",
      label: "Triggers",
      name: "Scanner triggers",
      align: "right",
      detailed: true,
      sort: (r) => r.triggerCount,
      has: (r) => r.triggerCount > 0,
      cell: (r) => r.triggerCount,
      cellClass: () => "tabular-nums",
    },
  );
  return cols;
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ id: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full border border-border-strong bg-panel p-0.5 text-xs">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`mj-press min-h-[32px] rounded-full px-3 font-medium transition-colors ${value === o.id ? "bg-gold-wash-strong text-gold-light" : "text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Every sector ranked. Opens in a calm "Simple" view with the few columns
 * that answer "who is strong and who is turning"; "Detailed" adds the
 * rest. A column that has no value on any row (data not sent yet) is left
 * out instead of showing a column of dashes. Tap a row to see its stocks.
 */
export function SectorsTable({ rows, showKindToggle, market }: { rows: SectorRow[]; showKindToggle: boolean; market: Market }) {
  const [view, setView] = useState<View>("simple");
  const [period, setPeriod] = useState<Period>("4W");
  const [kind, setKind] = useState<"sector" | "industry">("sector");
  const [sortKey, setSortKey] = useState<string>("mrs");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [selectedSector, setSelectedSector] = useState<string | null>(null);

  const filtered = showKindToggle ? rows.filter((r) => r.kind === kind) : rows;
  // RS rank history applies to sectors only (DECISIONS.md).
  const showRsRankHistory = !showKindToggle || kind === "sector";

  const all = useMemo(() => buildColumns(period, showRsRankHistory), [period, showRsRankHistory]);
  const forView = all.filter((c) => view === "detailed" || !c.detailed);
  const columns = forView.filter((c) => !c.has || filtered.some(c.has));
  const hiddenEmpty = forView.filter((c) => c.has && !filtered.some(c.has)).map((c) => c.name);
  const hasDeltaColumn = columns.some((c) => c.id === "delta");

  const sorted = useMemo(() => {
    const col = all.find((c) => c.id === sortKey) ?? all.find((c) => c.id === "mrs")!;
    const key = col.sort!;
    return [...filtered].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      return ka < kb ? -sortDir : ka > kb ? sortDir : 0;
    });
  }, [filtered, sortKey, sortDir, all]);

  function toggleSort(id: string) {
    if (sortKey === id) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(id);
      setSortDir(id === "rank" || id === "sector" ? 1 : -1);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Table view" value={view} onChange={setView} options={[{ id: "simple", label: "Simple" }, { id: "detailed", label: "Detailed" }]} />
          {showKindToggle && (
            <Segmented label="Sectors or industries" value={kind} onChange={setKind} options={[{ id: "sector", label: "Sectors" }, { id: "industry", label: "Industries" }]} />
          )}
        </div>
        {view === "detailed" && hasDeltaColumn && (
          <div className="flex items-center gap-2 text-xs text-muted">
            RS change over
            <Segmented label="RS change period" value={period} onChange={setPeriod} options={(["4W", "13W", "26W", "52W"] as Period[]).map((p) => ({ id: p, label: p }))} />
          </div>
        )}
      </div>

      <ScrollHint />
      <div className="flex min-w-0 flex-1 flex-wrap gap-5 lg:flex-nowrap">
        <div className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-border bg-panel">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                {columns.map((c) => {
                  const active = sortKey === c.id;
                  const cls = `whitespace-nowrap px-3.5 py-3 text-xs font-medium text-muted ${ALIGN[c.align ?? "left"]}`;
                  if (!c.sort) {
                    return (
                      <th key={c.id} scope="col" className={cls}>
                        {c.label}
                      </th>
                    );
                  }
                  return (
                    <th key={c.id} scope="col" aria-sort={active ? (sortDir === 1 ? "ascending" : "descending") : "none"} className={cls}>
                      <button type="button" onClick={() => toggleSort(c.id)} className="inline-flex min-h-[32px] items-center gap-1 rounded hover:text-text">
                        {c.label}
                        {active ? <span aria-hidden="true">{sortDir === 1 ? "▲" : "▼"}</span> : null}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-3 py-8">
                    <EmptyState>No sector data for this market yet.</EmptyState>
                  </td>
                </tr>
              )}
              {sorted.map((row) => (
                <tr
                  key={row.sector}
                  onClick={() => setSelectedSector(selectedSector === row.sector ? null : row.sector)}
                  className={`cursor-pointer border-b border-row-border last:border-b-0 hover:bg-panel-alt ${selectedSector === row.sector ? "bg-gold-wash" : ""}`}
                >
                  {columns.map((c) => (
                    <td key={c.id} className={`whitespace-nowrap px-3.5 py-3 ${ALIGN[c.align ?? "left"]} ${c.cellClass?.(row) ?? ""}`}>
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedSector && <ConstituentsPanel market={market} sector={selectedSector} onClose={() => setSelectedSector(null)} />}
      </div>

      <details className="sx-legend rounded-xl border border-border bg-panel px-4 py-3 text-xs text-muted">
        <summary className="cursor-pointer select-none font-medium text-text">What do these columns mean?</summary>
        <ul className="mt-3 space-y-2 leading-relaxed">
          <li>
            <span className="text-gold-light">★</span> Focus sector: Stage 2, RS above 0, and RS improving over 4 and 13 weeks.
          </li>
          <li className="flex flex-wrap items-center gap-1.5">
            Stages: <Chip variant="yellow">1 Base</Chip> <Chip variant="green">2 Advancing</Chip> <Chip variant="amber">3 Topping</Chip> <Chip variant="red">4 Declining</Chip>
          </li>
          <li>RS vs market: Mansfield relative strength against the Nifty 500 / S&amp;P 500. Above 0 means stronger than the market.</li>
          <li>RS change 1W and Places moved compare this week with last week.</li>
          {showRsRankHistory && <li>RS rank path: the sector&apos;s 1-99 strength percentile among all sectors, 30, 15 and 5 days ago and now. Higher is stronger.</li>}
          <li>
            Traded value vs 10W: <span className="text-pos">1.5× or more</span> · <span className="text-warn">1.0-1.5×</span> · <span className="text-neg">below 1.0×</span>
          </li>
          {hiddenEmpty.length > 0 && <li>Not shown because no data has arrived for them yet: {hiddenEmpty.join(", ")}.</li>}
        </ul>
      </details>
    </div>
  );
}
