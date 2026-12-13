/**
 * Live Indian digit grouping for money boxes (12,34,567): the last three
 * digits, then pairs - thousands, lakhs, crores. Pure helpers so the
 * typing behaviour (format as you type, keep the cursor where it was) is
 * unit-tested; the React box lives in components/mutual-funds/mf-ui.tsx.
 */

/** Groups a string of digits the Indian way: "1234567" -> "12,34,567". */
export function groupIndian(digits: string): string {
  const d = digits.replace(/^0+(?=\d)/, "");
  if (d.length <= 3) return d;
  const last3 = d.slice(-3);
  const rest = d.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** Whole rupees as Indian-grouped text, without the ₹ sign. */
export function formatIndianNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  return groupIndian(String(Math.max(0, Math.round(n))));
}

/** Reads typed text ("12,34,567", "₹ 5,00,000") back into a number; null when empty. */
export function parseIndianNumber(text: string): number | null {
  const digits = text.replace(/\D/g, "");
  if (!digits) return null;
  return Number(digits);
}

/**
 * Re-formats what the user just typed and works out where the cursor goes:
 * after the same count of digits it was after before the commas moved.
 */
export function reformatWithCaret(raw: string, caret: number, maxDigits = 13): { text: string; caret: number; value: number | null } {
  const digitsBefore = raw.slice(0, caret).replace(/\D/g, "").length;
  let digits = raw.replace(/\D/g, "").slice(0, maxDigits);
  // leading zeros collapse, so the cursor index has to shrink with them
  const leading = digits.length - digits.replace(/^0+(?=\d)/, "").length;
  digits = digits.slice(leading);
  const want = Math.max(0, Math.min(digits.length, digitsBefore - leading));
  const text = groupIndian(digits);
  let pos = 0;
  let seen = 0;
  while (pos < text.length && seen < want) {
    if (/\d/.test(text[pos])) seen++;
    pos++;
  }
  return { text, caret: pos, value: digits ? Number(digits) : null };
}

/**
 * Digit grouping for a market: India groups in lakhs/crores (12,34,567),
 * the US in thousands (1,234,567).
 */
export function groupDigits(digits: string, market: "IN" | "US"): string {
  if (market === "IN") return groupIndian(digits);
  const d = digits.replace(/^0+(?=\d)/, "");
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** A number as grouped input text with up to `maxDecimals` decimals, no trailing zeros ("1,23,456.5"). */
export function formatDecimalForInput(n: number | null, market: "IN" | "US", maxDecimals = 2): string {
  if (n === null || !Number.isFinite(n) || n < 0) return "";
  const fixed = n.toFixed(maxDecimals).replace(/\.?0+$/, "");
  const [whole, frac] = fixed.split(".");
  return frac ? `${groupDigits(whole, market)}.${frac}` : groupDigits(whole, market);
}

/**
 * Like reformatWithCaret but keeps one decimal point (prices like 2,512.45
 * and fractional US shares). The typed text is re-grouped as you type and
 * the cursor stays after the same digit (or the dot) it was after.
 */
export function reformatDecimalWithCaret(
  raw: string,
  caret: number,
  { market, maxDecimals = 2, maxDigits = 13 }: { market: "IN" | "US"; maxDecimals?: number; maxDigits?: number },
): { text: string; caret: number; value: number | null } {
  // Keep digits and the first dot only.
  let seenDot = false;
  let cleaned = "";
  let cleanedCaret = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const keep = /\d/.test(ch) || (ch === "." && maxDecimals > 0 && !seenDot);
    if (ch === "." && keep) seenDot = true;
    if (keep) {
      cleaned += ch;
      if (i < caret) cleanedCaret++;
    }
  }
  const dot = cleaned.indexOf(".");
  let whole = dot === -1 ? cleaned : cleaned.slice(0, dot);
  let frac = dot === -1 ? null : cleaned.slice(dot + 1, dot + 1 + maxDecimals);
  // Caret as "n characters of the cleaned string before it"; work out which part it is in.
  const caretInWhole = dot === -1 || cleanedCaret <= dot;
  let wholeCaretDigits = caretInWhole ? cleanedCaret : whole.length;
  const fracCaret = caretInWhole ? 0 : Math.min(cleanedCaret - dot - 1, frac?.length ?? 0);

  whole = whole.slice(0, maxDigits);
  wholeCaretDigits = Math.min(wholeCaretDigits, whole.length);
  const leading = whole.length - whole.replace(/^0+(?=\d)/, "").length;
  whole = whole.slice(leading);
  wholeCaretDigits = Math.max(0, wholeCaretDigits - leading);
  if (whole === "" && frac !== null) whole = "0";

  const groupedWhole = groupDigits(whole, market);
  let text = groupedWhole;
  if (frac !== null) text += `.${frac}`;

  let pos: number;
  if (caretInWhole) {
    pos = 0;
    let seen = 0;
    while (pos < groupedWhole.length && seen < wholeCaretDigits) {
      if (/\d/.test(groupedWhole[pos])) seen++;
      pos++;
    }
  } else {
    pos = groupedWhole.length + 1 + fracCaret;
  }
  if (frac === null) frac = "";
  const numeric = whole === "" ? null : Number(`${whole}${frac ? `.${frac}` : ""}`);
  return { text, caret: pos, value: numeric };
}
