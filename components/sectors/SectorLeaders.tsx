import type { SectorRow } from "@/lib/sectors-page-data";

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

/** Podium of the 3 strongest sectors by RS rank, plus this week's biggest risers and fallers. */
export function SectorLeaders({ rows }: { rows: SectorRow[] }) {
  const sectors = rows.filter((r) => r.kind === "sector" && r.rank != null);
  if (sectors.length === 0) return null;
  const top = [...sectors].sort((a, b) => a.rank! - b.rank!).slice(0, 3);
  const withMove = sectors.filter((r) => r.rankMove1w != null && r.rankMove1w !== 0);
  const risers = [...withMove].filter((r) => r.rankMove1w! > 0).sort((a, b) => b.rankMove1w! - a.rankMove1w!).slice(0, 3);
  const fallers = [...withMove].filter((r) => r.rankMove1w! < 0).sort((a, b) => a.rankMove1w! - b.rankMove1w!).slice(0, 3);
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Sector leaders">
      <h2 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Leadership this week</h2>
      <div className="grid gap-3 lg:grid-cols-[2fr_1fr_1fr]">
        <div className="grid gap-3 sm:grid-cols-3">
          {top.map((r, i) => (
            <div key={r.sector} className="mj-idea-card rounded-xl border border-border bg-panel p-3.5" style={{ animationDelay: `${i * 90}ms` }}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-lg" aria-label={`Rank ${r.rank}`}>{medals[i]}</span>
                {r.stage && <span className="rounded-full border border-gold-border px-2 py-0.5 text-[11px] text-gold-light">Stage {r.stage} · {STAGE_LABEL[r.stage]}</span>}
              </div>
              <div className="mt-2 truncate font-serif text-base font-semibold">{r.sector}</div>
              <div className="mt-0.5 text-xs text-muted">
                RS {r.mrs != null ? r.mrs.toFixed(2) : "—"}
                {r.priceChg1w != null && (
                  <>
                    {" "}· 1W <span className={r.priceChg1w >= 0 ? "text-pos" : "text-neg"}>{r.priceChg1w >= 0 ? "+" : ""}{r.priceChg1w.toFixed(1)}%</span>
                  </>
                )}
              </div>
              <Spark values={r.sparkline} />
            </div>
          ))}
        </div>
        <Mover title="Rising fastest" rows={risers} tone="pos" />
        <Mover title="Losing ground" rows={fallers} tone="neg" />
      </div>
    </section>
  );
}
