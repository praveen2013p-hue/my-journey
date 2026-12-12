"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatIndianNumber, reformatWithCaret } from "@/lib/indian-number";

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
        <span className="flex justify-between text-[11px]">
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

const boxCls =
  "inline-flex h-10 items-center gap-1 rounded-lg border border-border-strong bg-field px-2.5 text-text focus-within:border-gold-border focus-within:ring-1 focus-within:ring-gold-border";
/** 16px text so phones don't zoom in when the box is tapped. */
const boxInputCls = "min-w-0 bg-transparent text-right text-base font-semibold tabular-nums outline-none";

/**
 * Money box with live Indian grouping (12,34,567) as you type; the cursor
 * stays after the digit you just typed. Phones get the number keypad.
 * Blurred in privacy mode except while you are typing in it.
 */
export function MoneyInput({ value, onChange, label, width = "w-[8.5rem]" }: { value: number; onChange: (v: number) => void; label: string; width?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const [text, setText] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current !== null && el && document.activeElement === el) {
      el.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });
  return (
    <span className={boxCls} data-privacy-blur>
      <span aria-hidden className="text-sm text-muted">
        ₹
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        aria-label={label}
        className={`${boxInputCls} ${width}`}
        value={text ?? formatIndianNumber(value)}
        onFocus={() => setText(formatIndianNumber(value))}
        onBlur={() => setText(null)}
        onChange={(e) => {
          const r = reformatWithCaret(e.target.value, e.target.selectionStart ?? e.target.value.length);
          caret.current = r.caret;
          setText(r.text);
          onChange(r.value ?? 0);
        }}
      />
    </span>
  );
}

/** Small number box for % and years: digits and (if allowed) one decimal point, kept between min and max when you leave it. */
export function SmallNumberInput({
  value,
  onChange,
  label,
  suffix,
  min,
  max,
  decimals = 1,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  suffix: string;
  min: number;
  max: number;
  decimals?: number;
}) {
  const [text, setText] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <span className={boxCls}>
      <input
        type="text"
        inputMode={decimals > 0 ? "decimal" : "numeric"}
        autoComplete="off"
        enterKeyHint="done"
        aria-label={label}
        className={`${boxInputCls} w-[3.25rem]`}
        value={text ?? String(value)}
        onFocus={() => setText(String(value))}
        onBlur={() => {
          setText(null);
          onChange(clamp(value));
        }}
        onChange={(e) => {
          let t = e.target.value.replace(decimals > 0 ? /[^\d.]/g : /\D/g, "");
          const dot = t.indexOf(".");
          if (dot >= 0) t = t.slice(0, dot + 1) + t.slice(dot + 1).replace(/\./g, "").slice(0, decimals);
          t = t.slice(0, 5);
          setText(t);
          const n = Number(t);
          if (t !== "" && t !== "." && Number.isFinite(n)) onChange(Math.min(max, n));
        }}
      />
      <span aria-hidden className="text-sm text-muted">
        {suffix}
      </span>
    </span>
  );
}

/**
 * A slider with a typing box beside its label, both showing the same value:
 * drag for a rough number, type for an exact one. Typing past the slider's
 * end is allowed (the slider just sits at its end).
 */
export function SliderInput({
  label,
  kind,
  value,
  min,
  max,
  step,
  onChange,
  ends,
  boxMax,
  hint,
}: {
  label: string;
  kind: "money" | "pct" | "years";
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  ends?: [string, string];
  /** Largest value the box accepts (defaults to the slider's max). */
  boxMax?: number;
  hint?: string;
}) {
  return (
    <div className="block text-xs text-muted">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span>
          {label}
          {hint && <span className="block text-[11px]">{hint}</span>}
        </span>
        {kind === "money" ? (
          <MoneyInput value={value} onChange={onChange} label={label} />
        ) : (
          <SmallNumberInput
            value={value}
            onChange={onChange}
            label={label}
            suffix={kind === "pct" ? "%" : value === 1 ? "yr" : "yrs"}
            min={min}
            max={boxMax ?? max}
            decimals={kind === "pct" ? 1 : 0}
          />
        )}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        className="nps-range mt-2"
        aria-label={`${label} slider`}
      />
      {ends && (
        <span className="flex justify-between text-[11px]">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      )}
    </div>
  );
}
