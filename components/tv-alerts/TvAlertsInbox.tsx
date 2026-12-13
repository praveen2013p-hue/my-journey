"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openChart } from "@/components/chart/ChartViewer";
import { ChartIcon, ExternalLinkIcon, SearchIcon } from "@/components/icons";
import { ChartButton } from "@/components/TradingViewLink";
import { toast } from "@/lib/toast";
import { parseChartQuery, tradingViewChartUrl } from "@/lib/tv-chart";
import { openMyLayout, pointAtMyLayout } from "@/lib/tv-layout-client";
import { PRICE_ALERT_MESSAGE, type TvInboxItem } from "@/lib/tv-inbox";

const POLL_MS = 20_000;
const SEEN_KEY = "mj.tvAlerts.lastSeenId";

type Filter = "all" | "IN" | "US" | "other";

function istTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

function formatPrice(price: number | null, market: TvInboxItem["market"]): string {
  if (price === null) return "—";
  const digits = price < 10 ? 4 : 2;
  const n = price.toLocaleString(market === "IN" ? "en-IN" : "en-US", { maximumFractionDigits: digits });
  return market === "IN" ? `₹${n}` : market === "US" ? `$${n}` : n;
}

function readSeen(): number {
  try {
    return Number(window.localStorage.getItem(SEEN_KEY) ?? "0") || 0;
  } catch {
    return 0;
  }
}

export function TvAlertsInbox({
  initialItems,
  webhookBase,
  isOwner,
}: {
  initialItems: TvInboxItem[];
  webhookBase: string;
  isOwner: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [chartQuery, setChartQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [seenBefore, setSeenBefore] = useState<number | null>(null);
  const [setupOpen, setSetupOpen] = useState(initialItems.length === 0);
  const latestId = useRef(initialItems[0]?.id ?? 0);

  // "New" = arrived since the last visit to this page.
  useEffect(() => {
    // One-time read of a client-only value on mount (same pattern as the
    // sidebar's collapsed state) - it doesn't exist during SSR.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeenBefore(readSeen());
    if (initialItems[0]) {
      try {
        window.localStorage.setItem(SEEN_KEY, String(initialItems[0].id));
      } catch {
        /* private mode */
      }
    }
  }, [initialItems]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/tv-alerts?limit=100", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items: TvInboxItem[] };
      const fresh = data.items.filter((i) => i.id > latestId.current);
      if (fresh.length > 0 && latestId.current > 0) {
        const first = fresh[0];
        toast(`🔔 ${fresh.length === 1 ? `${first.ticker ?? "Alert"}${first.text ? ` · ${first.text}` : ""}` : `${fresh.length} new TradingView alerts`}`, "success", 6000);
      }
      if (data.items[0]) {
        latestId.current = Math.max(latestId.current, data.items[0].id);
        try {
          window.localStorage.setItem(SEEN_KEY, String(latestId.current));
        } catch {
          /* private mode */
        }
      }
      setItems(data.items);
    } catch {
      /* offline - try again next tick */
    }
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const shown = useMemo(() => {
    const q = search.trim().toUpperCase();
    return items.filter((i) => {
      if (filter === "IN" && i.market !== "IN") return false;
      if (filter === "US" && i.market !== "US") return false;
      if (filter === "other" && i.market !== null) return false;
      if (!q) return true;
      return `${i.ticker ?? ""} ${i.exchange ?? ""} ${i.text ?? ""} ${i.alertName ?? ""}`.toUpperCase().includes(q);
    });
  }, [items, filter, search]);

  const today = items.filter((i) => now - new Date(i.receivedAt).getTime() < 24 * 3600_000).length;
  const tickers = new Set(items.map((i) => i.ticker).filter(Boolean)).size;

  function openTyped(e: React.FormEvent) {
    e.preventDefault();
    const t = parseChartQuery(chartQuery);
    if (!t) {
      toast("Type a symbol like SBIN, BSE:500112 or NASDAQ:AAPL", "error");
      return;
    }
    if (!openMyLayout(t)) openChart(t);
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${what} copied`);
    } catch {
      toast("Couldn't copy - select the text and copy it by hand", "error");
    }
  }

  async function copyFullUrl() {
    try {
      const res = await fetch("/api/admin/webhook-url", { cache: "no-store" });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "failed");
      await navigator.clipboard.writeText(data.url);
      toast("Webhook URL (with your secret) copied - paste it into TradingView");
    } catch {
      toast("Couldn't copy the webhook URL", "error");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Summary + open any chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.2fr]">
        <section className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-panel p-4" aria-label="Alert summary">
          {[
            { k: "Last 24 hours", v: today },
            { k: "In the inbox", v: items.length },
            { k: "Stocks", v: tickers },
          ].map((s) => (
            <div key={s.k} className="min-w-0">
              <div className="text-xs text-muted">{s.k}</div>
              <div className="text-[28px] font-semibold tabular-nums">{s.v}</div>
            </div>
          ))}
          <p className="col-span-3 flex items-center gap-2 text-xs text-muted">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pos opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-pos" />
            </span>
            Live · checks for new alerts every 20 seconds while this page is open
          </p>
        </section>

        <form onSubmit={openTyped} className="flex flex-col gap-2.5 rounded-xl border border-border bg-panel p-4" aria-label="Open any chart">
          <label htmlFor="chart-q" className="text-xs font-semibold uppercase tracking-wider text-muted">
            Open any chart
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width={18} height={18} />
              <input
                id="chart-q"
                value={chartQuery}
                onChange={(e) => setChartQuery(e.target.value)}
                placeholder="SBIN, NSE:RELIANCE, NASDAQ:AAPL"
                autoCapitalize="characters"
                autoComplete="off"
                className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field pl-10 pr-3 uppercase placeholder:normal-case"
              />
            </div>
            <button type="submit" className="mj-press inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-4 font-semibold text-bg hover:bg-gold-hover">
              <ChartIcon width={18} height={18} /> Chart
            </button>
          </div>
          <p className="text-xs text-muted">A plain name like SBIN opens the NSE chart.</p>
        </form>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["all", "All"],
            ["IN", "India"],
            ["US", "US"],
            ["other", "Other"],
          ] as Array<[Filter, string]>
        ).map(([f, label]) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${filter === f ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted hover:text-text"}`}
          >
            {label}
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by stock or note"
          aria-label="Filter alerts"
          className="ml-auto min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 text-sm sm:w-64"
        />
      </div>

      {/* Inbox */}
      <section className="overflow-hidden rounded-xl border border-border bg-panel" aria-label="Alerts">
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
            <div className="text-4xl" aria-hidden="true">🔔</div>
            <p className="font-semibold">{items.length === 0 ? "No TradingView alerts yet" : "Nothing matches this filter"}</p>
            {items.length === 0 && (
              <p className="max-w-md text-sm text-muted">
                Set an alert in TradingView with this site&apos;s webhook (steps below). It shows up here the moment it fires.
              </p>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-row-border">
            {shown.map((i) => {
              const isNew = seenBefore !== null && i.id > seenBefore;
              const target = i.ticker ? { exchange: i.exchange ?? "NSE", ticker: i.ticker } : null;
              return (
                <li key={i.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 ${isNew ? "bg-gold-wash" : ""}`}>
                  <div className="flex min-w-[150px] items-center gap-2">
                    {target ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!openMyLayout(target)) openChart(target);
                        }}
                        className="text-left"
                        title="Show chart"
                      >
                        <div className="font-serif text-lg font-semibold text-gold-light hover:underline">{i.ticker}</div>
                        <div className="text-[11px] uppercase tracking-wider text-muted">{i.exchange ?? "—"}{i.interval ? ` · ${i.interval}` : ""}</div>
                      </button>
                    ) : (
                      <div className="text-sm font-semibold text-muted">Message</div>
                    )}
                    {isNew && <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold uppercase text-bg">New</span>}
                  </div>
                  <div className="min-w-[90px] text-lg font-semibold tabular-nums">{formatPrice(i.price, i.market)}</div>
                  <div className="min-w-0 flex-1 basis-60 text-sm">
                    {i.text ?? i.alertName ?? <span className="text-muted">No note</span>}
                  </div>
                  <div className="text-right text-xs text-muted" title={istTime(i.receivedAt) + " IST"}>
                    <div>{ago(i.receivedAt, now)}</div>
                    <div className="tabular-nums">{istTime(i.receivedAt)}</div>
                  </div>
                  {target && (
                    <div className="flex items-center gap-1.5">
                      <ChartButton exchange={target.exchange} ticker={target.ticker} label="Chart" />
                      <a
                        href={tradingViewChartUrl(target)}
                        onMouseDown={(e) => pointAtMyLayout(e.currentTarget, target)}
                        onKeyDown={(e) => pointAtMyLayout(e.currentTarget, target)}
                        onClick={(e) => pointAtMyLayout(e.currentTarget, target)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${target.ticker} in TradingView`}
                        title="Open in TradingView"
                        className="mj-press inline-flex h-9 w-9 items-center justify-center rounded-md border border-border-strong bg-panel-alt text-muted hover:text-gold-light"
                      >
                        <ExternalLinkIcon width={16} height={16} />
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Setup steps */}
      <section className="rounded-xl border border-border bg-panel">
        <button
          type="button"
          onClick={() => setSetupOpen((o) => !o)}
          aria-expanded={setupOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
        >
          <span className="font-semibold">How to send a TradingView alert here</span>
          <span className="text-muted" aria-hidden="true">{setupOpen ? "−" : "+"}</span>
        </button>
        {setupOpen && (
          <div className="flex flex-col gap-4 border-t border-border px-4 py-4 text-sm">
            <ol className="flex list-decimal flex-col gap-2 pl-5">
              <li>In TradingView, create an alert (price cross, trendline, indicator - any kind).</li>
              <li>
                Open the <b>Notifications</b> tab, tick <b>Webhook URL</b> and paste the URL below.
              </li>
              <li>
                In the <b>Message</b> box, paste the message below and change the note. Save.
              </li>
            </ol>

            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">1 · Webhook URL</div>
              <code className="block break-all rounded-lg border border-border bg-panel-alt p-3 text-xs">
                {webhookBase}?secret=YOUR_WEBHOOK_SECRET
              </code>
              <div className="mt-2 flex flex-wrap gap-2">
                {isOwner && (
                  <button type="button" onClick={copyFullUrl} className="mj-press min-h-[40px] rounded-lg border border-gold bg-gold px-3 text-xs font-semibold text-bg hover:bg-gold-hover">
                    Copy URL with my secret
                  </button>
                )}
                <span className="self-center text-xs text-muted">The secret is never shown on screen; the button puts it straight on your clipboard.</span>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">2 · Message</div>
              <code className="block break-all rounded-lg border border-border bg-panel-alt p-3 text-xs">{PRICE_ALERT_MESSAGE}</code>
              <button
                type="button"
                onClick={() => copy(PRICE_ALERT_MESSAGE, "Message")}
                className="mj-press mt-2 min-h-[40px] rounded-lg border border-border-strong bg-panel-alt px-3 text-xs font-semibold hover:bg-panel"
              >
                Copy message
              </button>
              <p className="mt-2 text-xs text-muted">
                Plain words work too (for example &ldquo;SBIN broke 800&rdquo;) - they arrive as a message without a chart button.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
