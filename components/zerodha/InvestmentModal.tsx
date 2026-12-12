"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Market, ZerodhaInvestmentRow, ZerodhaYearPlan } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { projectInvestment } from "@/lib/zerodha-plan";

/** undefined = never touched, so the cell shows the default %. */
type YearText = { target_pct?: string; retain_pct?: string; actual_earning?: string };

const field = "min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-2.5 py-1.5 text-sm text-text";
const cell = "h-9 w-full min-w-[72px] rounded-md border border-border-strong bg-field px-2 text-right text-sm tabular-nums text-text";

const toNum = (t: string | undefined) => (t === undefined || t.trim() === "" ? null : Number(t));

/** Adds a new Zerodha amount, or edits / deletes one, with an optional year-by-year plan. */
export function InvestmentModal({ investment, trigger, market: addMarket = "IN" }: { investment?: ZerodhaInvestmentRow; trigger: "add" | "edit"; market?: Market }) {
  const market: Market = investment?.market ?? addMarket;
  const sym = market === "US" ? "$" : "₹";
  const router = useRouter();
  const thisYear = new Date().getFullYear();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [name, setName] = useState(investment?.name ?? "");
  const [amount, setAmount] = useState(investment ? String(investment.amount) : "");
  const [startYear, setStartYear] = useState(String(investment?.start_year ?? thisYear));
  const [years, setYears] = useState(String(investment?.years ?? 10));
  const [targetPct, setTargetPct] = useState(String(investment?.target_pct ?? 15));
  const [retainPct, setRetainPct] = useState(String(investment?.retain_pct ?? 10));
  const [notes, setNotes] = useState(investment?.notes ?? "");
  const [plan, setPlan] = useState<Record<number, YearText>>(() => {
    const out: Record<number, YearText> = {};
    for (const p of investment?.year_plan ?? []) {
      out[p.year] = {
        target_pct: p.target_pct == null ? undefined : String(p.target_pct),
        retain_pct: p.retain_pct == null ? undefined : String(p.retain_pct),
        actual_earning: p.actual_earning == null ? undefined : String(p.actual_earning),
      };
    }
    return out;
  });

  const start = Number(startYear);
  const count = Math.min(50, Math.max(1, Math.floor(Number(years)) || 1));
  const yearList = Number.isInteger(start) && start > 1900 ? Array.from({ length: count }, (_, i) => start + i) : [];

  const yearPlan: ZerodhaYearPlan[] = yearList
    .map((year): ZerodhaYearPlan | null => {
      const t = plan[year];
      if (!t) return null;
      // Only keep a year's % when it differs from the default, so changing the default later still moves every other year.
      const tp = toNum(t.target_pct);
      const rp = toNum(t.retain_pct);
      return {
        year,
        target_pct: tp !== null && tp !== Number(targetPct) ? tp : null,
        retain_pct: rp !== null && rp !== Number(retainPct) ? rp : null,
        actual_earning: toNum(t.actual_earning),
      };
    })
    .filter((p): p is ZerodhaYearPlan => p !== null && (p.target_pct !== null || p.retain_pct !== null || p.actual_earning !== null));

  const preview = (() => {
    const a = Number(amount), t = Number(targetPct), r = Number(retainPct);
    if (amount.trim() === "" || !yearList.length || ![a, t, r].every(Number.isFinite) || yearPlan.some((p) => [p.target_pct, p.retain_pct, p.actual_earning].some((v) => v !== null && !Number.isFinite(v)))) return null;
    return projectInvestment({ amount: a, start_year: start, years: count, target_pct: t, retain_pct: r, year_plan: yearPlan });
  })();

  function setYear(year: number, key: keyof YearText, value: string) {
    setPlan((p) => ({ ...p, [year]: { ...p[year], [key]: value } }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(investment ? `/api/zerodha/${investment.id}` : "/api/zerodha", {
        method: investment ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market,
          name,
          amount: amount === "" ? null : Number(amount),
          start_year: start,
          years: Number(years),
          target_pct: targetPct === "" ? null : Number(targetPct),
          retain_pct: retainPct === "" ? null : Number(retainPct),
          year_plan: yearPlan,
          notes,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.error === "string" ? body.error : "Couldn't save.");
      }
      setOpen(false);
      if (!investment) {
        setName(""); setAmount(""); setNotes(""); setPlan({});
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!investment) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/zerodha/${investment.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Couldn't delete.");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  return (
    <>
      {trigger === "add" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
        >
          + Add new amount
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-[36px] rounded-lg border border-border-strong px-3 text-sm text-muted hover:border-gold-border hover:text-gold-light"
        >
          Edit / plan years
        </button>
      )}

      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={investment ? "Edit Zerodha amount" : "Add Zerodha amount"}>
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-panel">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="font-serif text-xl font-semibold">{investment ? "Edit amount" : "Add new amount"}{" "}
                <span className="align-middle text-sm font-normal text-muted">{market === "US" ? "🇺🇸 US Market, in $" : "🇮🇳 Indian Market, in ₹"}</span>
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text">
                ✕
              </button>
            </div>

            <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className="col-span-2 text-xs text-muted sm:col-span-2">
                    Name
                    <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="e.g. Swing capital 2027" className={`mt-0.5 ${field}`} />
                  </label>
                  <label className="text-xs text-muted">
                    Amount ({sym})
                    <input value={amount} onChange={(e) => setAmount(e.target.value)} required type="number" step="any" min="0" placeholder="500000" className={`mt-0.5 ${field}`} />
                  </label>
                  <label className="text-xs text-muted">
                    Start year
                    <input value={startYear} onChange={(e) => setStartYear(e.target.value)} required type="number" min="1990" max="2100" className={`mt-0.5 ${field}`} />
                  </label>
                  <label className="text-xs text-muted">
                    Years to plan
                    <input value={years} onChange={(e) => setYears(e.target.value)} required type="number" min="1" max="50" className={`mt-0.5 ${field}`} />
                  </label>
                  <label className="text-xs text-muted">
                    Target return % a year
                    <input value={targetPct} onChange={(e) => setTargetPct(e.target.value)} required type="number" step="any" className={`mt-0.5 ${field}`} />
                  </label>
                  <label className="text-xs text-muted">
                    Retain % of original amount
                    <input value={retainPct} onChange={(e) => setRetainPct(e.target.value)} required type="number" step="any" min="0" max="100" className={`mt-0.5 ${field}`} />
                  </label>
                  <label className="col-span-2 text-xs text-muted">
                    Notes (optional)
                    <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={`mt-0.5 ${field}`} />
                  </label>
                </div>
                <p className="mt-2 text-xs text-muted">
                  Retain % is worked out on the amount you put in, not on the earning or the growing balance.
                  {Number(amount) > 0 && Number.isFinite(Number(retainPct)) && (
                    <>
                      {" "}Here that keeps <b className="text-text">{formatMoney(market, (Number(amount) * Number(retainPct)) / 100)}</b> a year in Zerodha
                      (never more than the year earned). The rest of each year&apos;s earning is counted as taken out.
                    </>
                  )}
                </p>

                <div className="mt-4 rounded-lg border border-gold-border/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div>
                      <div className="text-sm font-semibold">Plan for each year</div>
                      <div className="text-xs text-muted">Type a different target % or retain % for any year. Gold = different from the default above.</div>
                    </div>
                    {Object.keys(plan).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPlan((p) => Object.fromEntries(Object.entries(p).map(([y, v]) => [y, { ...v, target_pct: undefined, retain_pct: undefined }])))}
                        className="rounded-md border border-border-strong px-2.5 py-1 text-xs text-muted hover:text-text"
                      >
                        Same % every year
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto border-t border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-muted">
                          <th scope="col" className="px-3 py-2 text-left font-medium">Year</th>
                          <th scope="col" className="px-2 py-2 text-right font-medium">Target %</th>
                          <th scope="col" className="px-2 py-2 text-right font-medium">Retain % of original</th>
                          <th scope="col" className="px-2 py-2 text-right font-medium">Actual earning {sym}</th>
                          <th scope="col" className="px-2 py-2 text-right font-medium">Target earning</th>
                          <th scope="col" className="px-2 py-2 text-right font-medium">Kept</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">Closing</th>
                        </tr>
                      </thead>
                      <tbody>
                        {yearList.map((year, i) => {
                          const t = plan[year];
                          const row = preview?.rows[i];
                          const differs = (v: string | undefined, d: string) => v !== undefined && v.trim() !== "" && Number(v) !== Number(d);
                          const tOver = differs(t?.target_pct, targetPct);
                          const rOver = differs(t?.retain_pct, retainPct);
                          return (
                            <tr key={year} className="border-t border-border/60">
                              <td className="px-3 py-1.5 font-medium">{year}</td>
                              <td className="px-2 py-1.5">
                                <input aria-label={`${year} target %`} type="number" step="any" value={t?.target_pct ?? targetPct} onChange={(e) => setYear(year, "target_pct", e.target.value)} className={`${cell} ${tOver ? "border-gold text-gold-light" : ""}`} />
                              </td>
                              <td className="px-2 py-1.5">
                                <input aria-label={`${year} retain %`} type="number" step="any" min="0" max="100" value={t?.retain_pct ?? retainPct} onChange={(e) => setYear(year, "retain_pct", e.target.value)} className={`${cell} ${rOver ? "border-gold text-gold-light" : ""}`} />
                              </td>
                              <td className="px-2 py-1.5">
                                <input aria-label={`${year} actual earning`} type="number" step="any" value={t?.actual_earning ?? ""} placeholder="—" onChange={(e) => setYear(year, "actual_earning", e.target.value)} className={cell} />
                              </td>
                              <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-muted">{row ? formatMoney(market, row.targetEarning) : "—"}</td>
                              <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-pos">{row ? formatMoney(market, row.retained) : "—"}</td>
                              <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{row ? formatMoney(market, row.closing) : "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {preview && (
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-panel-alt p-3 text-xs">
                    <div><div className="text-muted">Value after {count} yrs</div><div className="mt-0.5 text-sm font-semibold tabular-nums">{formatMoney(market, preview.finalValue)}</div></div>
                    <div><div className="text-muted">Kept invested</div><div className="mt-0.5 text-sm font-semibold tabular-nums text-pos">{formatMoney(market, preview.totalRetained)}</div></div>
                    <div><div className="text-muted">Taken out</div><div className="mt-0.5 text-sm font-semibold tabular-nums text-gold-light">{formatMoney(market, preview.totalWithdrawn)}</div></div>
                  </div>
                )}
                {error && <p className="mt-3 text-sm text-neg">{error}</p>}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border px-6 py-3">
                <div>
                  {investment &&
                    (confirmDelete ? (
                      <span className="flex items-center gap-2 text-sm">
                        <span className="text-neg">Delete this amount?</span>
                        <button type="button" disabled={busy} onClick={remove} className="rounded-md border border-neg-border bg-neg-wash px-2.5 py-1 font-semibold text-neg">Yes, delete</button>
                        <button type="button" onClick={() => setConfirmDelete(false)} className="px-2 py-1 text-muted">Keep</button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setConfirmDelete(true)} className="text-sm text-muted hover:text-neg">Delete</button>
                    ))}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setOpen(false)} className="min-h-[40px] rounded-lg border border-border-strong px-3.5 text-sm text-muted">Cancel</button>
                  <button type="submit" disabled={busy} className="min-h-[40px] rounded-lg border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60">
                    {busy ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
