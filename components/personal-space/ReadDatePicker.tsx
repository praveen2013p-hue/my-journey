"use client";

import {
  decodeReadDate,
  encodeReadDate,
  monthName,
  readYearOptions,
} from "@/lib/personal-space/read-date";

export interface ReadDateValue {
  year: number;
  month: number | null;
  day: number | null;
}

export function readDateValueFrom(
  iso: string | null | undefined,
  fallbackYear: number,
): ReadDateValue {
  const d = decodeReadDate(iso);
  return d
    ? { year: d.year, month: d.month, day: d.day }
    : { year: fallbackYear, month: null, day: null };
}

export function readDateIso(v: ReadDateValue): string {
  return encodeReadDate(v.year, v.month, v.month ? v.day : null);
}

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Year is all you need; month and day are optional, so an old book can be
 * logged as just "2019" and a recent one to the exact day.
 */
export function ReadDatePicker({
  value,
  onChange,
  thisYear,
  idPrefix = "read",
}: {
  value: ReadDateValue;
  onChange: (v: ReadDateValue) => void;
  thisYear: number;
  idPrefix?: string;
}) {
  const field =
    "min-h-[42px] w-full rounded-lg border border-border-strong bg-field px-2.5 py-2 text-sm text-text";
  const days = value.month ? daysIn(value.year, value.month) : 31;
  return (
    <div className="grid grid-cols-[1.1fr_1.2fr_0.9fr] gap-2">
      <label className="text-[11px] text-muted" htmlFor={`${idPrefix}-year`}>
        Year
        <select
          id={`${idPrefix}-year`}
          value={value.year}
          onChange={(e) => onChange({ ...value, year: Number(e.target.value) })}
          className={field}
        >
          {readYearOptions(thisYear).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      <label className="text-[11px] text-muted" htmlFor={`${idPrefix}-month`}>
        Month <span className="opacity-70">(optional)</span>
        <select
          id={`${idPrefix}-month`}
          value={value.month ?? ""}
          onChange={(e) => {
            const month = e.target.value ? Number(e.target.value) : null;
            onChange({ ...value, month, day: month ? value.day : null });
          }}
          className={field}
        >
          <option value="">Any month</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>
              {monthName(m)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-[11px] text-muted" htmlFor={`${idPrefix}-day`}>
        Day <span className="opacity-70">(optional)</span>
        <select
          id={`${idPrefix}-day`}
          value={value.day ?? ""}
          disabled={!value.month}
          onChange={(e) =>
            onChange({
              ...value,
              day: e.target.value ? Number(e.target.value) : null,
            })
          }
          className={`${field} disabled:opacity-50`}
        >
          <option value="">Any day</option>
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
