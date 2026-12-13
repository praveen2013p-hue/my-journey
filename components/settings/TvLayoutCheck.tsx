"use client";

import { useState } from "react";
import { layoutUrl, tradingViewChartUrl } from "@/lib/tv-chart";
import { goldBtn, plainBtn } from "./SettingCard";

/**
 * Settings > Trading data > My TradingView chart, once a layout is saved:
 * a "tap to test" link (the same link every Open-in-TradingView button
 * builds) and the two fixes for TradingView's "Can't open this chart
 * layout" page. A saved layout is private on TradingView, so it only opens
 * in a browser that is signed in to TradingView. On a phone the site's
 * home-screen app opens links in its own little browser, which usually is
 * NOT signed in - that was why Praveen's layout didn't open (Dec 2026).
 */
export function TvLayoutCheck({ layoutId }: { layoutId: string }) {
  const [copied, setCopied] = useState(false);
  const testUrl = tradingViewChartUrl({ exchange: "NSE", ticker: "SBIN" }, layoutId);

  async function copy() {
    try {
      await navigator.clipboard.writeText(testUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked - the link text is visible to copy by hand */
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-border bg-panel-alt p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-pos">✓ Saved: layout {layoutId}</span>
        <span className="text-xs text-muted">({layoutUrl(layoutId).replace("https://www.", "")})</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <a href={testUrl} target="_blank" rel="noopener noreferrer" className={goldBtn} style={{ color: "var(--color-bg)" }}>
          Tap to test with SBIN ↗
        </a>
        <button type="button" onClick={copy} className={plainBtn}>
          {copied ? "Copied ✓" : "Copy test link"}
        </button>
      </div>
      <p className="mt-2.5 text-xs text-muted">
        <b className="text-text">Working:</b> TradingView opens with your indicators and drawings, showing SBIN.
      </p>
      <p className="mt-1.5 text-xs text-muted">
        <b className="text-text">“Can&apos;t open this chart layout”:</b> that browser isn&apos;t signed in to TradingView (your layouts are private). Fix it either way:
      </p>
      <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs text-muted">
        <li>Sign in to TradingView in the browser that opened, then tap the test again. On a phone, the site&apos;s home-screen app opens links in its own small browser, so sign in there once, or open this site in Safari/Chrome where you are signed in.</li>
        <li>
          Or, in TradingView, turn on view-only sharing for this layout (layout name menu, top right &gt; Share). Then it opens in any browser, signed in or not. (
          <a href="https://www.tradingview.com/support/solutions/43000606515-how-to-share-charts-in-view-only-mode/" target="_blank" rel="noopener noreferrer" className="underline">
            TradingView help
          </a>
          )
        </li>
      </ol>
      <p className="mt-1.5 text-xs text-muted">
        Every chart icon and ticker on the site now opens this layout, switched to that stock. Empty the box above and save to get the small in-site chart back.
      </p>
    </div>
  );
}
