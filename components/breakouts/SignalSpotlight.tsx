import { TradingViewLink } from "@/components/TradingViewLink";
import type { BreakoutRow } from "@/lib/breakouts-data";

const GRADE_TONE: Record<string, string> = {
  A: "border-pos-border bg-pos-wash text-pos",
  B: "border-warn-border bg-warn-wash text-warn",
  C: "border-neg-border bg-neg-wash text-neg",
};

function ScoreRing({ score }: { score: number }) {
  const C = 2 * Math.PI * 22;
  const tone = score >= 60 ? "var(--color-pos)" : score >= 40 ? "var(--color-warn)" : "var(--color-neg)";
  return (
    <svg viewBox="0 0 52 52" className="h-14 w-14 shrink-0 -rotate-90" role="img" aria-label={`Quality score ${score}`}>
      <circle cx="26" cy="26" r="22" fill="none" stroke="var(--color-border)" strokeWidth="5" />
      <circle cx="26" cy="26" r="22" fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(score / 100) * C} ${C}`} className="mj-goal-ring" />
      <text x="26" y="26" transform="rotate(90 26 26)" textAnchor="middle" dominantBaseline="central" className="fill-current text-[13px] font-bold">
        {score}
      </text>
    </svg>
  );
}

/**
 * Above the scanner table: the week at a glance (grade split, average
 * score, busiest sector) and the three highest-scoring setups as idea
 * cards, like a research desk's "top picks". Same rows as the table; the
 * table stays the full list.
 */
export function SignalSpotlight({ rows, label }: { rows: BreakoutRow[]; label: string }) {
  if (rows.length === 0) return null;
  const grades = { A: 0, B: 0, C: 0 } as Record<string, number>;
  for (const r of rows) grades[r.grade] = (grades[r.grade] ?? 0) + 1;
  const scored = rows.filter((r) => r.qualityScore != null);
  const avg = scored.length ? Math.round(scored.reduce((s, r) => s + (r.qualityScore ?? 0), 0) / scored.length) : null;
  const sectors = new Map<string, number>();
  for (const r of rows) if (r.sector) sectors.set(r.sector, (sectors.get(r.sector) ?? 0) + 1);
  const topSector = [...sectors.entries()].sort((a, b) => b[1] - a[1])[0];
  const top = [...rows].sort((a, b) => (b.qualityScore ?? -1) - (a.qualityScore ?? -1)).slice(0, 3);

  return (
    <section className="flex flex-col gap-3" aria-label={`${label} spotlight`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-border-strong bg-panel px-3 py-1.5 text-muted">
          <b className="text-text">{rows.length}</b> {label.toLowerCase()}
        </span>
        {(["A", "B", "C"] as const).map((g) => (
          <span key={g} className={`rounded-full border px-3 py-1.5 font-semibold ${GRADE_TONE[g]}`}>
            Grade {g} · {grades[g] ?? 0}
          </span>
        ))}
        {avg != null && (
          <span className="rounded-full border border-border-strong bg-panel px-3 py-1.5 text-muted">
            Avg score <b className="text-text">{avg}</b>
          </span>
        )}
        {topSector && (
          <span className="rounded-full border border-gold-border bg-gold-wash px-3 py-1.5 text-gold-light">
            Busiest sector: <b>{topSector[0]}</b> ({topSector[1]})
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {top.map((r, i) => {
          const above = r.breakoutLevel ? ((r.triggerPrice - r.breakoutLevel) / r.breakoutLevel) * 100 : null;
          return (
            <article key={r.id} className="mj-wealth-card mj-idea-card relative overflow-hidden rounded-2xl border p-4" style={{ animationDelay: `${i * 80}ms` }}>
              <span aria-hidden="true" className="absolute right-3 top-1 font-serif text-6xl font-semibold text-gold/10">
                {i + 1}
              </span>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-muted">
                    {i === 0 ? "Top setup" : `#${i + 1} setup`} · {r.market}
                  </p>
                  <TradingViewLink exchange={r.exchange} ticker={r.ticker} className="mt-0.5 font-serif text-2xl" />
                  <p className="truncate text-xs text-muted">{[r.sector, r.industry].filter(Boolean).join(" · ") || "Sector not set"}</p>
                </div>
                {r.qualityScore != null && <ScoreRing score={Math.round(r.qualityScore)} />}
              </div>
              <dl className="mt-3 grid grid-cols-4 gap-2 border-t border-border pt-3 text-center">
                <div>
                  <dt className="text-[11px] uppercase text-muted">Grade</dt>
                  <dd className={`mx-auto mt-0.5 w-fit rounded-full border px-2 text-xs font-bold ${GRADE_TONE[r.grade]}`}>{r.grade}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase text-muted">Vol ×</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">{r.volRatio != null ? r.volRatio.toFixed(1) : "—"}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase text-muted">RS rtg</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">{r.rsRating ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase text-muted">vs level</dt>
                  <dd className={`mt-0.5 text-sm font-semibold tabular-nums ${above == null ? "" : above > 5 ? "text-warn" : "text-pos"}`}>
                    {above == null ? "—" : `${above >= 0 ? "+" : ""}${above.toFixed(1)}%`}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </section>
  );
}
