"use client";

import { useState } from "react";
import type { TaxYear } from "@/lib/money-tools/tax";
import { CARD, EYEBROW, FIELD, LABEL } from "./ui";

export function ReportsPanel({ years }: { years: TaxYear[] }) {
  const [fy, setFy] = useState<string>(years[0] ? String(years[0].fyStart) : "all");
  const q = fy === "all" ? "" : `&fy=${fy}`;
  const items = [
    { fmt: "pdf", icon: "📄", title: "PDF report", text: "Goals, coming-up dates and capital gains on a few clean pages. Good to print or send to your CA." },
    { fmt: "xlsx", icon: "📊", title: "Excel report", text: "The same figures plus every closed trade, one sheet each, ready to sort and filter." },
  ];
  return (
    <section className={CARD} aria-label="Reports">
      <h2 className={EYEBROW}>One-tap reports</h2>
      <p className="mt-1 text-xs text-muted">Made fresh from your latest data each time you tap.</p>
      <label className={`${LABEL} mt-4 block max-w-xs`}>
        Which year
        <select value={fy} onChange={(e) => setFy(e.target.value)} className={FIELD}>
          {years.map((y) => <option key={y.fyStart} value={y.fyStart}>{y.label}</option>)}
          <option value="all">Every year</option>
        </select>
      </label>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {items.map((i) => (
          <a key={i.fmt} href={`/api/reports/money?format=${i.fmt}${q}`} download
            className="group flex min-h-[44px] flex-col gap-1 rounded-2xl border border-border bg-panel-alt p-4 transition hover:border-gold">
            <span className="text-3xl" aria-hidden="true">{i.icon}</span>
            <span className="font-serif text-lg font-semibold">{i.title}</span>
            <span className="text-xs text-muted">{i.text}</span>
            <span className="mt-2 text-sm font-semibold text-gold-light group-hover:underline">Download ↓</span>
          </a>
        ))}
      </div>
      <p className="mt-4 text-[11px] text-muted">Privacy mode hides amounts on screen only. A downloaded file always has the real figures, so keep it safe.</p>
    </section>
  );
}
