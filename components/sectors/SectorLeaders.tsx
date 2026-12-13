import { leadersInStrongSectors } from "@/lib/sector-summary";
import type { SectorRow } from "@/lib/sectors-page-data";
import { StockLine } from "./SectorCompass";

const STAGE_LABEL: Record<number, string> = { 1: "Base", 2: "Advancing", 3: "Topping", 4: "Declining" };

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * 100).toFixed(1)},${(28 - ((v - min) / span) * 24).toFixed(1)}`)
    .join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg viewBox="0 0 100 30" className="h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={d} fill="none" stroke={up ? "var(--color-pos)" : "var(--color-neg)"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Mover({ title, rows, tone }: { title: string; rows: SectorRow[]; tone: "pos" | "neg" }) {
  if (!rows.length) return null;
  return (
    <div className="rounded-xl border border-border bg-panel-alt/60 p-3.5">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{title}</div>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.sector} className="flex items-center justify-between gap-2 text-sm">
            <span className="truncate">{r.sector}</span>
            <span className={`shrink-0 tabular-nums text-xs font-semibold ${tone === "pos" ? "text-pos" : "text-neg"}`}>
              {tone === "pos" ? "▲" : "▼"} {Math.abs(r.rankMove1w ?? 0)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The Leaders tab: first the stocks worth a look (scanner stocks with RS
 * above zero in Leading or Improving sectors), then the three strongest
 * sectors and this week's biggest risers and fallers.
 */
export function SectorLeaders({ rows }: { rows: SectorRow[] }) {
  const sectors = rows.filter((r) => r.kind === "sector" && r.rank != null);
  const buys = leadersInStrongSectors(rows);
  const top = [...sectors].sort((a, b) => a.rank! - b.rank!).slice(0, 3);
  const withMove = sectors.filter((r) => r.rankMove1w != null && r.rankMove1w !== 0);
  const risers = [...withMove].filter((r) => r.rankMove1w! > 0).sort((a, b) => b.rankMove1w! - a.rankMove1w!).slice(0, 3);
  const fallers = [...withMove].filter((r) => r.rankMove1w! < 0).sort((a, b) => a.rankMove1w! - b.rankMove1w!).slice(0, 3);
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-7" aria-label="Your stocks in strong sectors">
        <h2 className="font-serif text-xl font-semibold">Your stocks in strong sectors</h2>
        <p className="mt-1 text-xs text-muted">Scanner stocks with RS above zero in a Leading or Improving sector. Strongest first.</p>
        {buys.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No scanner stock sits in a Leading or Improving sector right now.</p>
        ) : (
          <ul className="mt-3">
            {buys.slice(0, 10).map(({ stock, sector }) => (
              <StockLine key={stock.ticker} stock={stock} sector={sector} />
            ))}
          </ul>
        )}
        {buys.length > 10 && <p className="mt-2 text-xs text-muted">+{buys.length - 10} more on the Compass tab, under each sector.</p>}
      </section>

      {sectors.length > 0 && (
        <section className="mj-wealth-card flex flex-col gap-5 rounded-2xl border p-5 sm:p-7" aria-label="Sector leaders">
          <div>
            <h2 className="font-serif text-xl font-semibold">Strongest sectors</h2>
            <p className="mt-1 text-xs text-muted">Top three by RS rank this week, with their 13-week RS line.</p>
          </div>
          <ol className="flex flex-col gap-3">
            {top.map((r, i) => (
              <li key={r.sector} className="mj-idea-card grid grid-cols-[auto_minmax(0,1fr)_88px] items-center gap-3 rounded-xl border border-border bg-panel px-4 py-3" style={{ animationDelay: `${i * 90}ms` }}>
                <span className="text-xl" aria-label={`Rank ${r.rank}`}>{medals[i]}</span>
                <span className="min-w-0">
                  <span className="block truncate font-serif text-base font-semibold">{r.sector}</span>
                  <span className="block truncate text-xs text-muted">
                    RS {r.mrs != null ? r.mrs.toFixed(1) : "—"}
                    {r.stage && <> · Stage {r.stage} {STAGE_LABEL[r.stage]}</>}
                  </span>
                </span>
                <Spark values={r.sparkline} />
              </li>
            ))}
          </ol>
          {(risers.length > 0 || fallers.length > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Mover title="Rising fastest" rows={risers} tone="pos" />
              <Mover title="Losing ground" rows={fallers} tone="neg" />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
