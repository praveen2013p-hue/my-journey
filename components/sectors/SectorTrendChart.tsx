"use client";

import { ColorType, createChart, LineSeries, type IChartApi } from "lightweight-charts";
import { useEffect, useRef } from "react";

export interface SectorTrendPoint {
  weekEnding: string;
  mrs: number | null;
  vsMa: number | null;
}

/** Sectors drill-down: real multi-week history (reuses the WeeklyChart pattern) instead of the 13W sparkline. */
export function SectorTrendChart({ points }: { points: SectorTrendPoint[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      height: 160,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#A3A39E",
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: "#2E3138" },
      },
      rightPriceScale: { borderColor: "#2E3138" },
      timeScale: { borderColor: "#2E3138" },
      crosshair: { mode: 0 },
    });
    chartRef.current = chart;

    const mrsSeries = chart.addSeries(LineSeries, {
      color: "#E8E6E1",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
    });
    const vsMaSeries = chart.addSeries(LineSeries, {
      color: "#E6CF5C",
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    mrsSeries.setData(
      points
        .filter((p): p is SectorTrendPoint & { mrs: number } => p.mrs !== null)
        .map((p) => ({ time: p.weekEnding, value: p.mrs })),
    );
    vsMaSeries.setData(
      points
        .filter((p): p is SectorTrendPoint & { vsMa: number } => p.vsMa !== null)
        .map((p) => ({ time: p.weekEnding, value: p.vsMa })),
    );
    mrsSeries.createPriceLine({
      price: 0,
      color: "#5A5E66",
      lineWidth: 1,
      lineStyle: 2, // dashed
      axisLabelVisible: false,
      title: "",
    });

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth });
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [points]);

  return (
    <div>
      <div ref={containerRef} className="mj-chart-reveal w-full" />
      <div className="mt-1.5 text-xs text-muted">White = Mansfield RS · yellow = % vs 30W MA · dashed = zero line</div>
    </div>
  );
}
