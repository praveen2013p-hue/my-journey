"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { EPFO_DECLARED_RATES, fyLabel, rateForFy } from "@/lib/provident-fund";

const cell = "h-10 w-24 rounded-md border border-border-strong bg-field px-2 text-right text-sm tabular-nums text-text";

/** Edit the interest rate for each financial year; blank uses EPFO's declared rate. */
export function RatesModal({ years, userRates }: { years: number[]; userRates: Record<number, number> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<number, string>>({});

  function show() {
    setValues(Object.fromEntries(years.map((y) => [y, userRates[y] === undefined ? "" : String(userRates[y])])));
    setError(null);
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/provident-fund/rates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rates: years.map((y) => ({ fy_start: y, rate_pct: values[y]?.trim() === "" ? null : values[y] })) }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === "string" ? body.error : "Couldn't save.");
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong px-3.5 text-sm font-semibold text-muted hover:border-gold-border hover:text-gold-light"
      >
        % Interest rates
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="PF interest rates">
            <div className="flex max-h-[94vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-border bg-panel sm:rounded-2xl">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 className="font-serif text-xl font-semibold">Interest rate by year</h2>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text">
                  ✕
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-3">
                <p className="mb-3 text-xs text-muted">
                  Leave a year blank to use EPFO&apos;s declared rate. Years EPFO hasn&apos;t declared yet use the latest rate until you set one.
                </p>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted">
                      <th scope="col" className="py-2 text-left font-medium">Year</th>
                      <th scope="col" className="py-2 text-right font-medium">EPFO rate</th>
                      <th scope="col" className="py-2 text-right font-medium">Your rate %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...years].reverse().map((y) => {
                      const declared = EPFO_DECLARED_RATES[y];
                      const fallback = rateForFy(y, {});
                      return (
                        <tr key={y} className="border-t border-border/60">
                          <td className="py-2 font-medium">{fyLabel(y)}</td>
                          <td className="py-2 text-right tabular-nums text-muted">
                            {declared !== undefined ? `${declared}%` : <span title="Not declared yet">{fallback.rate}% expected</span>}
                          </td>
                          <td className="py-2 text-right">
                            <input
                              aria-label={`${fyLabel(y)} rate`}
                              type="number"
                              step="0.01"
                              min="0"
                              max="30"
                              inputMode="decimal"
                              value={values[y] ?? ""}
                              placeholder={String(fallback.rate)}
                              onChange={(e) => setValues((v) => ({ ...v, [y]: e.target.value }))}
                              className={cell}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {error && <p className="mt-3 text-sm text-neg">{error}</p>}
              </div>
              <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
                <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] rounded-lg border border-border-strong px-3.5 text-sm text-muted">
                  Cancel
                </button>
                <button type="button" disabled={busy} onClick={save} className="min-h-[44px] rounded-lg border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
                  {busy ? "Saving…" : "Save rates"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
