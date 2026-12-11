"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { RefreshIcon } from "../icons";

const TRIGGER = 70;
const MAX = 110;

/**
 * Touch screens only (Dec 2026 polish): pull down from the very top of any
 * page to fetch fresh prices and numbers. It refreshes the data in place
 * (router.refresh) instead of reloading the whole app, so open panels,
 * scroll position and privacy mode stay as they are.
 */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  const start = useRef<{ x: number; y: number } | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    function blocked(target: EventTarget | null): boolean {
      // Never fight an open dialog, drawer or a sideways carousel.
      if (document.querySelector('[aria-modal="true"]')) return true;
      return target instanceof Element && Boolean(target.closest("[data-no-pull], .mj-carousel-track, input, textarea, select"));
    }
    function onStart(e: TouchEvent) {
      if (window.scrollY > 0 || e.touches.length !== 1 || blocked(e.target)) {
        start.current = null;
        return;
      }
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function onMove(e: TouchEvent) {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = e.touches[0].clientX - start.current.x;
      if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0) {
        if (pullRef.current) setPull((pullRef.current = 0));
        return;
      }
      // Resistance: the further you pull, the harder it gets.
      const next = Math.min(MAX, dy * 0.5);
      if (pullRef.current < TRIGGER && next >= TRIGGER) navigator.vibrate?.(8);
      setPull((pullRef.current = next));
    }
    function onEnd() {
      if (!start.current) return;
      start.current = null;
      if (pullRef.current >= TRIGGER) startRefresh(() => router.refresh());
      setPull((pullRef.current = 0));
    }
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  const shown = refreshing ? TRIGGER : pull;
  if (!shown) return null;
  const ready = refreshing || pull >= TRIGGER;
  return (
    <div className="mj-ptr" style={{ transform: `translate(-50%, ${shown - 44}px)` }} role="status" aria-live="polite">
      <span
        className={`mj-ptr-orb${ready ? " is-ready" : ""}${refreshing ? " is-spinning" : ""}`}
        style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }}
      >
        <RefreshIcon width={18} height={18} />
      </span>
      <span className="sr-only">{refreshing ? "Refreshing" : ready ? "Release to refresh" : "Pull to refresh"}</span>
    </div>
  );
}
