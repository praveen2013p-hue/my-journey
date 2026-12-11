"use client";

import { AreaSeries, ColorType, createChart, LineSeries, type IChartApi, type Time } from "lightweight-charts";
import { compactInr } from "@/lib/format-compact-inr";
import { onPrivacyChange, privateFormatter } from "@/lib/privacy";
import { useEffect, useRef } from "react";

export interface WealthGrowthPoint {
  /** "yyyy-mm-01" */
  time: string;
  invested: number;
  value: number;
  /** Null when this month falls outside the benchmark index table's coverage - that point is simply omitted from the line, never interpolated. */
  benchmark?: number | null;
}

function cssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** Overview's "how my wealth is growing" chart - cumulative invested vs. actual portfolio value vs. the same cash flows in a Nifty 50 benchmark, over every month on record. */
export function WealthGrowthChart({
  points,
  labels,
}: {
  points: WealthGrowthPoint[];
  /** Legend wording - Provident Fund says "PF balance" / "Money put in". */
  labels?: { value?: string; invested?: string };
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const muted = cssVar("--color-muted", "#A3A39E");
    const line = cssVar("--color-row-border", "#2E3138");
    const gold = cssVar("--color-gold", "#C9A24A");
    const chart = createChart(containerRef.current, {
      height: 260,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: muted,
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: line, style: 2 },
      },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.04 } },
      timeScale: { borderVisible: false },
      crosshair: { mode: 0 },
      // Canvas axis labels have no text nodes for the privacy mask, so the
      // formatter masks them itself and is re-applied when the mode flips.
      localization: { priceFormatter: privateFormatter(compactInr) },
      handleScroll: false,
      handleScale: false,
    });
    chartRef.current = chart;

    const valueSeries = chart.addSeries(AreaSeries, {
      lineColor: gold,
      lineWidth: 2,
      topColor: "rgba(201, 162, 74, 0.38)",
      bottomColor: "rgba(201, 162, 74, 0.02)",
      priceLineVisible: false,
      lastValueVisible: true,
    });
    const investedSeries = chart.addSeries(LineSeries, {
      color: "#A3A39E",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    const benchmarkSeries = chart.addSeries(LineSeries, {
      color: "#5B8DBE",
      lineWidth: 1,
      lineStyle: 2, // dashed - visually distinct from the two solid lines
      priceLineVisible: false,
      lastValueVisible: false,
    });

    valueSeries.setData(points.map((p) => ({ time: p.time as Time, value: p.value })));
    investedSeries.setData(points.map((p) => ({ time: p.time as Time, value: p.invested })));
    // Benchmark coverage can have gaps (DECISIONS.md) - points with no
    // coverage are left out entirely rather than interpolated across.
    benchmarkSeries.setData(
      points.filter((p) => p.benchmark != null).map((p) => ({ time: p.time as Time, value: p.benchmark! })),
    );

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    resizeObserver.observe(containerRef.current);
    const offPrivacy = onPrivacyChange(() => {
      chart.applyOptions({ localization: { priceFormatter: privateFormatter(compactInr) } });
    });

    return () => {
      resizeObserver.disconnect();
      offPrivacy();
      chart.remove();
      chartRef.current = null;
    };
  }, [points]);

  const hasBenchmark = points.some((p) => p.benchmark != null);
  return (
    <div>
      <div ref={containerRef} className="mj-chart-reveal w-full" />
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-gold" /> {labels?.value ?? "Portfolio value"}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-px w-4 bg-muted" /> {labels?.invested ?? "Total invested"}
        </span>
        {hasBenchmark && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t border-dashed border-[#5B8DBE]" /> Same money in Nifty 50 (approx.)
          </span>
        )}
      </div>
    </div>
  );
}
