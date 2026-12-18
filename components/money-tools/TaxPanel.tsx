"use client";

import { useState } from "react";
import type { TaxYear } from "@/lib/money-tools/tax";
import { CARD, EYEBROW, inr, usd } from "./ui";

function Money({ v, us = false }: { v: number; us?: boolean }) {
  const s = us ? usd(v) : inr(v);
  return <span className={v < 0 ? "text-neg" : v > 0 ? "text-pos" : "text-muted"}>{s}</span>;
}

export function TaxPanel({ years, empty }: { years: TaxYear[]; empty: boolean }) {
  const [fy, setFy] = useState<number | null>(years[0]?.fyStart ?? null);
  const y = years.find((x) => x.fyStart === fy) ?? years[0];

  if (empty || !y) {
    return (
      <section className={CARD}>
        <h2 className={EYEBROW}>Capital gains by year</h2>
        <p className="mt-3 rounded-xl border border-dashed border-border-strong p-6 text-center text-sm text-muted">
          Nothing to show yet. Once you close trades or withdraw from mutual funds, each financial year (April to March) appears here.
        </p>
      </section>
    );
  }

  const rows: Array<[string, React.ReactNode, string]> = [
    ["Same-day trades", <Money key="a" v={y.india.intraday} />, "Usually taxed as business income at your slab rate. Not included in the tax estimate."],
    ["Short-term gains (held up to 12 months)", <Money key="b" v={y.india.stcg} />, "20% tax."],
    ["Long-term gains from shares (over 12 months)", <Money key="c" v={y.india.ltcg} />, "12.5% above ₹1.25 lakh."],
    ["Mutual fund withdrawals (estimated profit part)", <Money key="d" v={y.mf.estGain} />, `${inr(y.mf.withdrawn)} withdrawn. Treated as long-term.`],
  ];

  return (
    <>
      <section className={CARD} aria-label="Capital gains summary">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={EYEBROW}>Capital gains · {y.label}</h2>
            <p className="mt-1 text-xs text-muted">1 April to 31 March. A guide for you and your CA, not tax advice.</p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Financial year">
            {years.map((x) => (
              <button key={x.fyStart} type="button" aria-pressed={x.fyStart === y.fyStart} onClick={() => setFy(x.fyStart)}
                className={`min-h-[36px] rounded-full border px-3 text-xs ${x.fyStart === y.fyStart ? "border-gold bg-gold-wash text-gold-light" : "border-border-strong text-muted hover:border-gold"}`}>
                {x.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-panel-alt p-3"><p className="text-[11px] text-muted">Closed Indian trades</p><p className="font-serif text-2xl font-semibold">{y.india.trades}</p></div>
          <div className="rounded-xl border border-border bg-panel-alt p-3"><p className="text-[11px] text-muted">Taxable short-term</p><p className="font-serif text-2xl font-semibold tabular-nums">{inr(y.taxableStcg)}</p></div>
          <div className="rounded-xl border border-border bg-panel-alt p-3"><p className="text-[11px] text-muted">Taxable long-term</p><p className="font-serif text-2xl font-semibold tabular-nums">{inr(y.taxableLtcg)}</p><p className="text-[10px] text-muted">after ₹1.25 L free ({inr(y.exemptionUsed)} used)</p></div>
          <div className="rounded-xl border border-warn-border bg-warn-wash p-3"><p className="text-[11px] text-muted">🟡 Estimated tax</p><p className="font-serif text-2xl font-semibold tabular-nums">{inr(y.estTax)}</p><p className="text-[10px] text-muted">includes 4% cess</p></div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">India (₹)</th><th className="py-2 pr-3 text-right">Profit / loss</th><th className="py-2">Note</th></tr></thead>
            <tbody>
              {rows.map(([label, value, note]) => (
                <tr key={label} className="border-b border-row-border"><td className="py-2 pr-3">{label}</td><td className="py-2 pr-3 text-right tabular-nums">{value}</td><td className="py-2 text-xs text-muted">{note}</td></tr>
              ))}
              <tr className="border-b border-row-border"><td className="py-2 pr-3">Fees paid on closed trades</td><td className="py-2 pr-3 text-right tabular-nums text-muted">{inr(y.india.fees)}</td><td className="py-2 text-xs text-muted">Already taken off the profits above.</td></tr>
              {y.india.best && <tr className="border-b border-row-border"><td className="py-2 pr-3">Best trade</td><td className="py-2 pr-3 text-right tabular-nums"><Money v={y.india.best.pnl} /></td><td className="py-2 text-xs text-muted">{y.india.best.symbol}</td></tr>}
              {y.india.worst && <tr><td className="py-2 pr-3">Worst trade</td><td className="py-2 pr-3 text-right tabular-nums"><Money v={y.india.worst.pnl} /></td><td className="py-2 text-xs text-muted">{y.india.worst.symbol}</td></tr>}
            </tbody>
          </table>
        </div>

        {y.us.trades > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted"><th className="py-2 pr-3">US trades ($)</th><th className="py-2 pr-3 text-right">Profit / loss</th><th className="py-2">Note</th></tr></thead>
              <tbody>
                <tr className="border-b border-row-border"><td className="py-2 pr-3">Held up to 2 years</td><td className="py-2 pr-3 text-right tabular-nums"><Money v={y.us.short} us /></td><td className="py-2 text-xs text-muted">Taxed at your slab rate in India.</td></tr>
                <tr><td className="py-2 pr-3">Held over 2 years</td><td className="py-2 pr-3 text-right tabular-nums"><Money v={y.us.long} us /></td><td className="py-2 text-xs text-muted">12.5% long-term. Dollars are not converted; ask your CA for the exchange-rate rule.</td></tr>
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          How it is worked out: each sell is matched to your oldest buy first (FIFO) after fees. A short-term loss reduces long-term gains; a long-term loss only reduces long-term gains. Mutual fund profit is estimated from your monthly entries (value before the withdrawal minus money put in), so the real figure on your fund statement can differ.
        </p>
      </section>
    </>
  );
}
