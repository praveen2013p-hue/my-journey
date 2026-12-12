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
