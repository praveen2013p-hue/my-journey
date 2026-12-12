"use client";

import { useId } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import type { MonteCarloResult, PlanPoint } from "@/lib/mf-swp";

const W = 640;
const H = 240;

/**
 * The money journey: value over the years (green while growing, gold
 * while withdrawing), money put in (dashed), money taken out (blue), and
 * the 10-90% range of the random-returns runs. Revealed left to right on
 * first paint; a gold cursor marks the year being played.
 */
export function JourneyChart({
  points,
  bands,
  growYears,
  cursorYear,
  startYear,
  showTakenOut = true,
}: {
  points: PlanPoint[];
  bands?: MonteCarloResult["bands"];
  growYears: number;
  cursorYear?: number | null;
  startYear: number;
  showTakenOut?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const total = Math.max(1, points[points.length - 1]?.year ?? 1);
  const p50max = bands?.length ? Math.max(...bands.map((b) => b.p50)) : 0;
  const maxV = Math.max(
    1,
    ...points.map((p) => Math.max(p.value, p.putIn, showTakenOut ? p.takenOut : 0)),
    bands?.length ? Math.min(Math.max(...bands.map((b) => b.p90)), Math.max(p50max, ...points.map((p) => p.value)) * 1.3) : 0,
  );
  const x = (year: number) => (year / total) * W;
  const y = (v: number) => H - (Math.min(v, maxV * 1.05) / maxV) * (H - 14);
  const line = (sel: (p: PlanPoint) => number, pts = points) => pts.map((p) => `${x(p.year)},${y(sel(p))}`).join(" ");
  const grow = points.filter((p) => p.year <= growYears);
  const swp = points.filter((p) => p.year >= growYears);
  const area = (pts: PlanPoint[]) => (pts.length > 1 ? `${x(pts[0].year)},${H} ${line((p) => p.value, pts)} ${x(pts[pts.length - 1].year)},${H}` : "");
  const band =
    bands && bands.length > 1
      ? `${bands.map((b) => `${x(b.year)},${y(b.p90)}`).join(" ")} ${[...bands].reverse().map((b) => `${x(b.year)},${y(b.p10)}`).join(" ")}`
      : "";
  const cursor = cursorYear === null || cursorYear === undefined ? null : points.find((p) => p.year >= cursorYear) ?? points[points.length - 1];
  const ticks = [0, 0.5, 1].map((t) => maxV * t);
  const yearTicks = Array.from(new Set([0, Math.round(total / 4), Math.round(total / 2), Math.round((3 * total) / 4), total]));

  return (
    <div className="relative">
      <div className="flex">
        <div className="relative h-[220px] w-12 shrink-0 text-[11px] text-muted sm:h-[260px]" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-1 -translate-y-1/2 tabular-nums" style={{ top: `${(y(t) / H) * 100}%` }}>
              {compactInr(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[220px] w-full sm:h-[260px]" preserveAspectRatio="none" role="img" aria-label="Money journey chart">
            <defs>
              <linearGradient id={`g-${id}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-grow)" stopOpacity="0.5" />
                <stop offset="100%" stopColor="var(--chart-grow)" stopOpacity="0.03" />
              </linearGradient>
              <linearGradient id={`s-${id}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--color-gold)" stopOpacity="0.5" />
                <stop offset="100%" stopColor="var(--color-gold)" stopOpacity="0.03" />
              </linearGradient>
              <clipPath id={`c-${id}`}>
                <rect className="mf-reveal" x="0" y="0" width={W} height={H} />
              </clipPath>
            </defs>
            {ticks.map((t) => (
              <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="var(--color-row-border)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
            ))}
            <g clipPath={`url(#c-${id})`}>
              {band && <polygon points={band} fill="var(--chart-band)" opacity="0.16" />}
              {grow.length > 1 && <polygon points={area(grow)} fill={`url(#g-${id})`} />}
              {swp.length > 1 && <polygon points={area(swp)} fill={`url(#s-${id})`} />}
              <polyline points={line((p) => p.putIn)} fill="none" stroke="var(--color-muted)" strokeWidth="1.3" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
              {showTakenOut && <polyline points={line((p) => p.takenOut)} fill="none" stroke="var(--chart-blue)" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />}
              {grow.length > 1 && <polyline points={line((p) => p.value, grow)} fill="none" stroke="var(--chart-grow)" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />}
              {swp.length > 1 && <polyline points={line((p) => p.value, swp)} fill="none" stroke="var(--color-gold)" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />}
            </g>
            {growYears > 0 && growYears < total && (
              <line x1={x(growYears)} x2={x(growYears)} y1="0" y2={H} stroke="var(--color-gold)" strokeOpacity="0.7" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
            )}
            {cursor && <line x1={x(cursor.year)} x2={x(cursor.year)} y1="0" y2={H} stroke="var(--color-gold-light)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
          </svg>
          {cursor && <span className="mf-cursor-dot" style={{ left: `${(x(cursor.year) / W) * 100}%`, top: `${(y(cursor.value) / H) * 100}%` }} />}
          {growYears > 0 && growYears < total && (
            <span className="absolute top-1 -translate-x-1/2 rounded-full bg-gold-wash px-2 py-0.5 text-[11px] font-semibold text-gold-light" style={{ left: `${(x(growYears) / W) * 100}%` }}>
              SWP starts
            </span>
          )}
          <div className="relative mt-1 h-4 text-[11px] text-muted" aria-hidden="true">
            {yearTicks.map((t) => (
              <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${(x(t) / W) * 100}%` }}>
                {startYear + t}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        {growYears > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-[var(--chart-grow)]" /> Growing
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-gold" /> Withdrawing
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-muted" /> Money put in
        </span>
        {showTakenOut && (
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[var(--chart-blue)]" /> Taken out (total)
          </span>
        )}
        {band && (
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-sm bg-[var(--chart-band)]/40" /> 8 in 10 market paths
          </span>
        )}
      </div>
    </div>
  );
}
