/** "₹4.79 Cr", "₹47.9 L", "₹85.2K", "₹950" - for chart axes and tight tiles. */
export function compactInr(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const trim = (x: number, d: number) => trimZeros(x.toFixed(d));
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7, a >= 1e9 ? 0 : 2)} Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5, a >= 1e6 ? 1 : 2)} L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3, 1)}K`;
  return `${sign}₹${Math.round(a)}`;
}

/**
 * "12.50" -> "12.5", "10.00" -> "10", "100" -> "100". Only zeros after a
 * decimal point go; the old /\.?0+$/ also ate whole-number zeros, so
 * ₹100 Cr showed as "₹1 Cr" (fixed Dec 2026).
 */
export function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}
