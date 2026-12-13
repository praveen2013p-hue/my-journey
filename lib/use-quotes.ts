"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isMarketOpen } from "./market-hours";
import type { Market } from "./db/schema-types";

export interface QuoteInfo {
  price: number;
  previousClose: number | null;
  asOf: string;
  stale: boolean;
}

export interface QuoteItem {
  market: Market;
  /** The provider symbol - omit (or pass null) when unmapped, so it's never fetched at all. */
  symbol: string | null;
}

const POLL_MS = 45_000;
/** Two widgets on one page asking for the same symbols within this window share one request. */
const SHARE_MS = 5_000;

function keyFor(market: Market, symbol: string): string {
  return `${market}:${symbol}`;
}

type QuoteMap = Record<string, QuoteInfo>;
const inFlight = new Map<string, { at: number; promise: Promise<QuoteMap | null> }>();

function fetchQuotesShared(market: Market, symbols: string[]): Promise<QuoteMap | null> {
  const url = `/api/quotes?market=${market}&symbols=${encodeURIComponent([...symbols].sort().join(","))}`;
  const now = Date.now();
  const hit = inFlight.get(url);
  if (hit && now - hit.at < SHARE_MS) return hit.promise;
  const promise = fetch(url)
    .then(async (res) => (res.ok ? ((await res.json()).quotes as QuoteMap) : null))
    .catch(() => null);
  inFlight.set(url, { at: now, promise });
  return promise;
}

export interface LiveQuotes {
  quotes: Map<string, QuoteInfo>;
  /** When the last successful fetch came back (this browser's clock), null before the first one. */
  updatedAt: Date | null;
  refreshing: boolean;
  refresh: () => void;
}

/**
 * BRIEF.md §10: poll every 30-60s only while the tab is visible and that
 * market is open; otherwise fetch once and let the page show "last close".
 * Also fetches again the moment you come back to the tab or window, so a
 * page left open in the background never shows an old P&L.
 */
export function useLiveQuotes(items: QuoteItem[]): LiveQuotes {
  const [quotes, setQuotes] = useState<Map<string, QuoteInfo>>(new Map());
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const itemsKey = items.map((i) => `${i.market}:${i.symbol ?? ""}`).join(",");
  const itemsRef = useRef(items);
  const fetchRef = useRef<() => void>(() => {});
  useEffect(() => {
    itemsRef.current = items;
  });

  useEffect(() => {
    let cancelled = false;

    async function fetchOnce() {
      const byMarket = new Map<Market, string[]>();
      for (const item of itemsRef.current) {
        if (!item.symbol) continue;
        const list = byMarket.get(item.market) ?? [];
        if (!list.includes(item.symbol)) list.push(item.symbol);
        byMarket.set(item.market, list);
      }
      if (byMarket.size === 0) return;

      setRefreshing(true);
      const results = await Promise.all(
        Array.from(byMarket.entries()).map(async ([market, symbols]) => {
          const data = await fetchQuotesShared(market, symbols);
          return data
            ? Object.entries(data).map(([symbol, q]) => [keyFor(market, symbol), q] as [string, QuoteInfo])
            : null;
        }),
      );

      if (cancelled) return;
      setRefreshing(false);
      if (results.some((r) => r !== null)) setUpdatedAt(new Date());
      setQuotes((prev) => {
        const next = new Map(prev);
        for (const list of results) for (const [k, v] of list ?? []) next.set(k, v);
        return next;
      });
    }
    fetchRef.current = () => void fetchOnce();

    fetchOnce();
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const anyOpen = itemsRef.current.some((i) => isMarketOpen(i.market));
      if (anyOpen) fetchOnce();
    }, POLL_MS);

    function onBack() {
      if (document.visibilityState === "visible") fetchOnce();
    }
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, [itemsKey]);

  const refresh = useCallback(() => fetchRef.current(), []);
  return { quotes, updatedAt, refreshing, refresh };
}

export function useQuotes(items: QuoteItem[]): Map<string, QuoteInfo> {
  return useLiveQuotes(items).quotes;
}

export function quoteKey(market: Market, symbol: string): string {
  return keyFor(market, symbol);
}
