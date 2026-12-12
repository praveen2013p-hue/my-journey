"use client";

import { useEffect, useState } from "react";
import { onLookChange } from "./theme-client";

/** Reads a design token from <html> (falls back during SSR or if unset). */
export function cssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** "#rrggbb" + alpha -> "rgba(...)" for canvas charts that can't read color-mix(). */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Bumps whenever the full-site look changes, so canvas charts (which copy
 * colours once at creation) can redraw in the new palette: add it to the
 * chart effect's dependencies.
 */
export function useLookVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => onLookChange(() => requestAnimationFrame(() => setV((x) => x + 1))), []);
  return v;
}
