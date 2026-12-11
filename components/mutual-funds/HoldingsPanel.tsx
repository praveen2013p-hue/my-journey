"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MutualFundHoldingRow } from "@/lib/db/schema-types";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney, formatPct } from "@/lib/format-money";
import { CATEGORY_META, holdingValue } from "@/lib/mf-holdings";
import { FundBasket } from "./MfCartoons";
import { HoldingModal } from "./HoldingModal";
import { useMf } from "./mf-plan";
import { TONE_DOT, TONE_TEXT, type Tone } from "./mf-ui";

const money = (n: number) => formatMoney("IN", n);
const DAY_MS = 86_400_000;

function diffTone(a: number, b: number): Tone {
  if (b <= 0) return a <= 0 ? "green" : "amber";
  const d = Math.abs(a - b) / b;
  return d <= 0.02 ? "green" : d <= 0.1 ? "amber" : "red";
}

function Donut({ parts }: { parts: Array<{ value: number; color: string; label: string }> }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const R = 42;
  const C = 2 * Math.PI * R;
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((s, p) => s + (p.value / total) * C, 0));
  return (
    <svg viewBox="0 0 120 120" className="h-36 w-36 shrink-0" aria-hidden="true">
      <circle cx="60" cy="60" r={R} fill="none" stroke="var(--color-panel-alt)" strokeWidth="16" />
      {parts.map((p, i) => {
        const len = (p.value / total) * C;
        return (
          <circle
            key={p.label}
            className="mf-donut-seg"
            style={{ animationDelay: `${i * 0.12}s` }}
            cx="60"
            cy="60"
            r={R}
            fill="none"
            stroke={p.color}
            strokeWidth="16"
            strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`}
            strokeDashoffset={-starts[i]}
            transform="rotate(-90 60 60)"
          />
        );
      })}
    </svg>
  );
}

function FundCard({ h, onEdit, onDelete, index }: { h: MutualFundHoldingRow; onEdit: () => void; onDelete: () => void; index: number }) {
  const [sure, setSure] = useState(false);
  const meta = CATEGORY_META[h.category];
  const value = holdingValue(h);
  const gain = value - h.invested_amount;
  const gainPct = h.invested_amount > 0 ? (gain / h.invested_amount) * 100 : null;
  const fromNav = h.units !== null && h.nav !== null && h.units > 0;
  return (
    <article className="mj-wealth-card mf-card-in flex min-w-0 flex-col gap-3 rounded-2xl border p-4" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg" style={{ background: `${meta.color}33` }} aria-hidden="true">
          {meta.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{h.scheme_name}</h3>
          <div className="mt-0.5 truncate text-[11px] text-muted">
            {h.amc ?? "Fund house not set"} · {meta.label.split(" (")[0]}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-[10px]">
          {h.plan && (
            <span className={`rounded-full border px-1.5 py-0.5 ${h.plan === "direct" ? "border-pos-border text-pos" : "border-warn-border text-warn"}`}>
              {h.plan === "direct" ? "Direct" : "Regular"}
            </span>
          )}
          <span className={`rounded-full border px-1.5 py-0.5 ${h.status === "active" ? "border-gold-border text-gold-light" : "border-border-strong text-muted"}`}>
            {h.status === "active" ? "SIP on" : h.status === "paused" ? "Paused" : "Sold"}
          </span>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-4">
        <div className="min-w-0">
          <dt className="text-[11px] text-muted">SIP</dt>
          <dd className="truncate font-semibold tabular-nums">{h.sip_amount ? `${compactInr(h.sip_amount)}/mo` : "—"}</dd>
          {h.sip_day && <dd className="text-[10px] text-muted">on the {h.sip_day}</dd>}
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] text-muted">Put in</dt>
          <dd className="truncate font-semibold tabular-nums">{compactInr(h.invested_amount)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] text-muted">Value</dt>
          <dd className="truncate font-semibold tabular-nums">{compactInr(value)}</dd>
          <dd className="text-[10px] text-muted">{fromNav ? "units × NAV" : h.current_value !== null ? "typed" : "= put in"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11px] text-muted">Gain</dt>
          <dd className={`truncate font-semibold tabular-nums ${gain >= 0 ? "text-pos" : "text-neg"}`}>{gainPct === null ? "—" : formatPct(gainPct)}</dd>
          <dd className={`truncate text-[10px] ${gain >= 0 ? "text-pos" : "text-neg"}`}>{compactInr(gain)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-row-border pt-2 text-[11px] text-muted">
        <span className="min-w-0 truncate">
          {h.nav !== null ? `NAV ₹${h.nav.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}${h.nav_date ? ` · ${h.nav_date}` : ""}` : h.scheme_code ? "NAV pending" : "No AMFI code: value typed by hand"}
          {h.units !== null && ` · ${h.units.toLocaleString("en-IN", { maximumFractionDigits: 3 })} units`}
        </span>
        <span className="flex gap-1">
          <button type="button" onClick={onEdit} className="rounded-md px-2 py-1 hover:bg-panel-alt hover:text-text">
            Edit
          </button>
          {sure ? (
            <button type="button" onClick={onDelete} className="rounded-md bg-neg-wash px-2 py-1 font-semibold text-neg">
              Remove?
            </button>
          ) : (
            <button type="button" onClick={() => setSure(true)} className="rounded-md px-2 py-1 hover:bg-panel-alt hover:text-neg">
              Remove
            </button>
          )}
        </span>
      </div>
      {h.notes && <p className="-mt-1 text-[11px] text-muted">📝 {h.notes}</p>}
    </article>
  );
}

/** Invested funds tab: every scheme you hold, its SIP and live value, your mix, and a check against the monthly record. */
export function HoldingsPanel() {
  const { base, holdings, summary } = useMf();
  const router = useRouter();
  const [editing, setEditing] = useState<MutualFundHoldingRow | null | "new">(null);
  const [refreshing, setRefreshing] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function refreshNav(auto = false) {
    setRefreshing(true);
    try {
      const res = await fetch("/api/mutual-fund-holdings/refresh-nav", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_id: base.profileId }),
      });
      const data = res.ok ? await res.json() : null;
      if (data?.updated) router.refresh();
      if (!auto) setNote(data ? `${data.updated} NAV${data.updated === 1 ? "" : "s"} updated${data.failed ? `, ${data.failed} not available` : ""}.` : "NAV service unavailable right now.");
    } finally {
      setRefreshing(false);
    }
  }

  // Refresh NAVs once a day on their own when this tab opens.
  useEffect(() => {
    const coded = holdings.filter((h) => h.scheme_code && h.status !== "redeemed");
    if (!coded.length) return;
    const stale = coded.some((h) => !h.nav_date || Date.now() - Date.parse(h.nav_date) > DAY_MS * 1.5);
    const key = `mj.mf.navcheck.${base.profileId}`;
    if (!stale || sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshNav(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, base.profileId]);

  async function remove(id: string) {
    await fetch(`/api/mutual-fund-holdings/${id}`, { method: "DELETE" });
    router.refresh();
  }

  const live = holdings.filter((h) => h.status !== "redeemed").sort((a, b) => holdingValue(b) - holdingValue(a));
  const sold = holdings.filter((h) => h.status === "redeemed");
  const addBtn = (
    <button type="button" onClick={() => setEditing("new")} className="flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover">
      + Add a fund
    </button>
  );
  const modal = editing !== null && <HoldingModal profileId={base.profileId} holding={editing === "new" ? null : editing} onClose={() => setEditing(null)} />;

  if (holdings.length === 0) {
    return (
      <section className="mj-wealth-card grid grid-cols-1 items-center gap-6 rounded-2xl border p-6 sm:grid-cols-[1fr_200px] sm:p-8" aria-label="Add your funds">
        <div>
          <h2 className="font-serif text-2xl font-semibold">Fill your basket</h2>
          <p className="mt-2 text-sm text-muted">
            Add each fund you hold: search by name and the app fills in the fund house, type and today&apos;s NAV. Add your SIP and units from your statement, and each fund&apos;s value updates on its own every day. Your monthly totals stay exactly as they are.
          </p>
          <div className="mt-4">{addBtn}</div>
        </div>
        <div className="mx-auto w-full max-w-[200px]">
          <FundBasket count={5} />
        </div>
        {modal}
      </section>
    );
  }

  const valueTone = diffTone(summary.value, base.currentValue);
  const sipTone = diffTone(summary.monthlySip, base.latestSip);
  const topAmc = summary.byAmc[0];

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Your funds">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Your funds</h2>
            <div className="mt-1 text-[32px] font-semibold leading-none tabular-nums">{money(summary.value)}</div>
            <p className="mt-1.5 text-xs text-muted">
              {summary.active} running · {summary.count - summary.active} paused or sold · {money(summary.monthlySip)}/mo SIP
              {summary.gainPct !== null && (
                <span className={summary.gain >= 0 ? "text-pos" : "text-neg"}> · {formatPct(summary.gainPct)} on {compactInr(summary.invested)} put in</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => refreshNav()} disabled={refreshing} className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong px-3 text-sm hover:bg-panel-alt disabled:opacity-60">
              {refreshing ? "Refreshing…" : "↻ Refresh NAVs"}
            </button>
            {addBtn}
          </div>
        </div>
        {note && <p className="mt-2 text-xs text-muted">{note}</p>}

        <div className="mt-5 grid grid-cols-1 gap-6 border-t border-border pt-5 lg:grid-cols-3">
          <div className="flex items-center gap-4">
            <Donut parts={summary.byCategory.map((c) => ({ value: c.value, color: CATEGORY_META[c.category].color, label: c.category }))} />
            <ul className="min-w-0 space-y-1 text-xs">
              {summary.byCategory.map((c) => (
                <li key={c.category} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATEGORY_META[c.category].color }} />
                  <span className="truncate">{CATEGORY_META[c.category].label.split(" (")[0]}</span>
                  <b className="ml-auto pl-2 tabular-nums">{c.pct.toFixed(0)}%</b>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0">
            <h3 className="mb-2 text-xs text-muted">By fund house</h3>
            <div className="flex flex-col gap-2">
              {summary.byAmc.slice(0, 5).map((a) => (
                <div key={a.amc}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate">{a.amc}</span>
                    <b className="tabular-nums">{a.pct.toFixed(0)}%</b>
                  </div>
                  <div className="mf-bar mt-1">
                    <span style={{ width: `${a.pct}%`, background: a.pct > 40 ? "#d9a441" : "#5fae69" }} />
                  </div>
                </div>
              ))}
            </div>
            {topAmc && topAmc.pct > 40 && summary.byAmc.length > 0 && <p className="mt-2 text-[11px] text-warn">🟡 {topAmc.pct.toFixed(0)}% with one fund house: consider spreading it out.</p>}
            {summary.regularCount > 0 && <p className="mt-1 text-[11px] text-warn">🟡 {summary.regularCount} regular plan{summary.regularCount === 1 ? "" : "s"}: direct plans usually cost 0.5-1% a year less.</p>}
          </div>

          <div className="min-w-0">
            <h3 className="mb-2 text-xs text-muted">Funds vs your monthly record</h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 font-medium" />
                  <th className="py-1 text-right font-medium">Funds</th>
                  <th className="py-1 text-right font-medium">Record</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-row-border">
                  <td className="py-1.5">Value</td>
                  <td className={`py-1.5 text-right tabular-nums ${TONE_TEXT[valueTone]}`}>
                    {TONE_DOT[valueTone]} {compactInr(summary.value)}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{compactInr(base.currentValue)}</td>
                </tr>
                <tr className="border-t border-row-border">
                  <td className="py-1.5">SIP a month</td>
                  <td className={`py-1.5 text-right tabular-nums ${TONE_TEXT[sipTone]}`}>
                    {TONE_DOT[sipTone]} {compactInr(summary.monthlySip)}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{compactInr(base.latestSip)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-1.5 text-[11px] text-muted">🟢 within 2% · 🟡 within 10% · 🔴 more apart. The monthly record still drives every total on this page.</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {live.map((h, i) => (
          <FundCard key={h.id} h={h} index={i} onEdit={() => setEditing(h)} onDelete={() => remove(h.id)} />
        ))}
      </div>

      {sold.length > 0 && (
        <details className="mj-wealth-card rounded-2xl border p-4">
          <summary className="cursor-pointer text-sm text-muted">Fully sold ({sold.length})</summary>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {sold.map((h, i) => (
              <FundCard key={h.id} h={h} index={i} onEdit={() => setEditing(h)} onDelete={() => remove(h.id)} />
            ))}
          </div>
        </details>
      )}
      {modal}
    </>
  );
}
