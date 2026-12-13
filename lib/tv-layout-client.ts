/**
 * The signed-in user's saved TradingView layout id, for links that open the
 * full chart on tradingview.com (Settings > Trading data). The app layout
 * hands it to <ChartViewer>, which records it here, so every ticker link on
 * the site can open the same layout without each page loading settings.
 * Links rewrite their href just before the browser follows them, so the
 * server-rendered HTML can stay the plain chart link.
 */
import { tradingViewChartUrl, type ChartTarget } from "./tv-chart";

let layoutId: string | null = null;

export function setMyTvLayout(id: string | null): void {
  layoutId = id;
}

function myTradingViewUrl(t: ChartTarget): string {
  return tradingViewChartUrl(t, layoutId);
}

/** For onMouseDown/onClick/onKeyDown on an <a>: points it at the saved layout before it opens. */
export function pointAtMyLayout(a: HTMLAnchorElement, t: ChartTarget): void {
  const url = myTradingViewUrl(t);
  if (a.href !== url) a.href = url;
}

/** The saved layout id, once the app layout has loaded it (null = none saved). */
export function myTvLayout(): string | null {
  return layoutId;
}
