/**
 * Privacy mode: one switch that hides every money amount on screen while
 * percentages stay visible (DECISIONS.md, "Privacy button").
 *
 * The choice lives in the `mj_privacy` cookie (this browser only, no
 * database row) so the root layout can stamp `<html data-privacy="on">` on
 * the server and the page never flashes real figures on reload.
 *
 * Masking works on what is rendered rather than at every call site: the
 * <PrivacyMask> observer runs `maskAmounts` over text nodes, and canvas
 * charts (which have no text nodes) wrap their axis formatter with
 * `privateFormatter`. Anything inside `[data-privacy-skip]` is left alone
 * (for example an exchange rate, which is not "my money").
 */

export const PRIVACY_COOKIE = "mj_privacy";
export const PRIVACY_EVENT = "mj-privacy-change";
export const MASK = "••••";

/**
 * A currency symbol followed by a number, with an optional sign before it and
 * an optional lakh/crore/thousand suffix after it: "₹1,23,456", "−₹4.5 L",
 * "-₹4.79 Cr", "$12,300.50", "₹85.2K", "Rs. 500". Percentages never carry a
 * currency symbol, so they never match.
 */
const AMOUNT_RE =
  /(?:([−-])\s?)?(₹|\$|Rs\.?\s?|INR\s?|USD\s?)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:Cr|L|K|k|M|B|lakhs?|crores?|lac)\b)?/g;

/** Masks every amount inside a string; returns the string unchanged when it has none. */
export function maskAmounts(text: string): string {
  return text.replace(AMOUNT_RE, (_m, sign: string | undefined, symbol: string) => `${sign ?? ""}${symbol.trim()}${MASK}`);
}

/** A bare number like "1,23,456" or "4.5 Cr" - masked only when it directly follows a currency symbol in a sibling text node (JSX like `₹{value}` renders two nodes). */
const BARE_NUMBER_RE = /^(\s*)\d[\d,]*(?:\.\d+)?(?:\s?(?:Cr|L|K|lakhs?|crores?))?([\s\S]*)$/;
const ENDS_WITH_SYMBOL_RE = /(₹|\$|Rs\.?|INR|USD)\s?$/;

export function maskBareNumberAfterSymbol(previous: string, text: string): string | null {
  if (!ENDS_WITH_SYMBOL_RE.test(previous)) return null;
  const m = BARE_NUMBER_RE.exec(text);
  if (!m) return null;
  return `${m[1]}${MASK}${m[2]}`;
}

export function isPrivacyOn(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.privacy === "on";
}

export function setPrivacy(on: boolean): void {
  document.documentElement.dataset.privacy = on ? "on" : "off";
  try {
    document.cookie = `${PRIVACY_COOKIE}=${on ? "on" : "off"}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // ignore - the attribute above still switches this tab
  }
  window.dispatchEvent(new CustomEvent(PRIVACY_EVENT, { detail: on }));
}

export function onPrivacyChange(cb: (on: boolean) => void): () => void {
  const handler = (e: Event) => cb((e as CustomEvent<boolean>).detail);
  window.addEventListener(PRIVACY_EVENT, handler);
  return () => window.removeEventListener(PRIVACY_EVENT, handler);
}

/** Wraps a canvas chart's number formatter so it prints a masked amount while privacy mode is on. */
export function privateFormatter(format: (n: number) => string): (n: number) => string {
  return (n) => (isPrivacyOn() ? maskAmounts(format(n)) : format(n));
}
