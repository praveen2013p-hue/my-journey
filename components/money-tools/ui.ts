export const FIELD = "mt-0.5 block min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-2.5 text-sm text-text";
export const LABEL = "text-[11px] text-muted";
export const BTN_GOLD = "min-h-[40px] rounded-lg bg-gold px-4 text-sm font-semibold text-black hover:bg-gold-hover disabled:opacity-50";
export const BTN_GHOST = "min-h-[40px] rounded-lg border border-border-strong px-3.5 text-sm text-text hover:border-gold";
export const CARD = "mj-wealth-card rounded-2xl border p-5 sm:p-6";
export const EYEBROW = "text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light";

export function inr(n: number): string {
  return `${n < 0 ? "−" : ""}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
}
export function usd(n: number): string {
  return `${n < 0 ? "−" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
}
export function ymLabel(ym: string): string {
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${M[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
}
export function dateLabel(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${ymLabel(iso).split(" ")[0]} ${iso.slice(0, 4)}`;
}
