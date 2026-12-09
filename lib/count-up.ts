import type { Market } from "./db/schema-types";
import { formatMoney } from "./format-money";

export type CountUpFormat = Market | "int" | "fixed1" | "fixed2";

/** Formats a mid-animation value exactly the way the final value is shown, so the last frame matches the static render. */
export function formatCountUp(value: number, format: CountUpFormat): string {
  switch (format) {
    case "IN":
    case "US":
      return formatMoney(format, value);
    case "fixed1":
      return value.toFixed(1);
    case "fixed2":
      return value.toFixed(2);
    default:
      return Math.round(value).toLocaleString("en-IN");
  }
}

/** easeOutExpo: fast start, long soft landing - reads as "settling" on the number. */
export function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

/** Value to show at elapsed ms of a count from `from` to `to` over `duration` ms. */
export function countUpValueAt(from: number, to: number, elapsed: number, duration: number): number {
  if (duration <= 0) return to;
  const t = Math.min(1, Math.max(0, elapsed / duration));
  return from + (to - from) * easeOutExpo(t);
}
