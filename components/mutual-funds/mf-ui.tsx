"use client";

import type { TaxMix } from "@/lib/mf-swp";

/** Small shared pieces for the Withdrawal and Planner tabs. */

export type Tone = "green" | "amber" | "red";

export const TONE_DOT: Record<Tone, string> = { green: "🟢", amber: "🟡", red: "🔴" };
export const TONE_TEXT: Record<Tone, string> = { green: "text-pos", amber: "text-warn", red: "text-neg" };

export function toneOfOdds(successPct: number): Tone {
  if (successPct >= 85) return "green";
  if (successPct >= 65) return "amber";
  return "red";
}

export function yearsText(years: number): string {
  const y = Math.floor(years);
  const m = Math.round((years - y) * 12);
  if (m === 12) return `${y + 1} yrs`;
  return m ? `${y} yrs ${m} mo` : `${y} yrs`;
}

export const fieldCls = "h-10 w-full rounded-lg border border-border-strong bg-field px-2.5 text-sm tabular-nums text-text";

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label className="min-w-0 text-xs text-muted">
      <span className="block truncate">{label}</span>
      <input
        className={`mt-1 ${fieldCls}`}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

export function SliderField({
  label,
  display,
  value,
  min,
  max,
  step,
  onChange,
  ends,
}: {
  label: string;
  display: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  ends?: [string, string];
}) {
  return (
    <label className="block text-xs text-muted">
      <span className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <b className="text-xl font-semibold tabular-nums text-text">{display}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="nps-range mt-2" aria-label={label} />
      {ends && (
        <span className="flex justify-between text-[10px]">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      )}
    </label>
  );
}

export function Readout({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-panel-alt p-3">
      <div className="truncate text-xs text-muted">
        {tone ? `${TONE_DOT[tone]} ` : ""}
        {label}
      </div>
      <div className={`mt-0.5 truncate text-lg font-semibold tabular-nums ${tone ? TONE_TEXT[tone] : ""}`} title={value}>
        {value}
      </div>
      {hint && <div className="truncate text-[11px] text-muted" title={hint}>{hint}</div>}
    </div>
  );
}

export function Row({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "pos" | "neg" | "warn" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-row-border py-2 first:border-t-0">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-[11px] text-muted">{hint}</div>}
      </div>
      <div className={`shrink-0 text-right font-semibold tabular-nums ${tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : tone === "warn" ? "text-warn" : ""}`}>{value}</div>
    </div>
  );
}

export function MixNote({ mix, fromFunds }: { mix: TaxMix; fromFunds: boolean }) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <p className="mt-3 text-[11px] text-muted">
      {fromFunds
        ? `Fund mix from your Invested funds: ${pct(mix.equity)} equity-taxed, ${pct(mix.debt)} debt, ${pct(mix.other)} other.`
        : "Treated as all equity funds. Add your funds in the Invested funds tab to use your real mix."}
    </p>
  );
}
