"use client";

import { useState } from "react";
import type { NpsEntryRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { monthLabel } from "@/lib/month-utils";
import {
  NPS_RULES_SOURCE,
  PARTIAL_MAX_BEFORE_60,
  WITHDRAWAL_KIND_LABEL,
  partialLimitsByMonth,
} from "@/lib/nps-withdrawal";
import { RuleIcon, type RuleIconName } from "./Cartoons";
import { inputCls } from "./GrowthProjection";
import { useNpsPlan } from "./plan-settings";
import { usePlanMath, type PlanBase } from "./use-plan-math";
import { WithdrawalModal } from "./WithdrawalModal";

const money = (n: number) => formatMoney("IN", n);

const RULES: Array<{ icon: RuleIconName; title: string; lines: string[] }> = [
  {
    icon: "cake",
    title: "Exit at 60",
    lines: [
      "Non-government: up to 80% cash, at least 20% buys a pension",
      "Government: up to 60% cash, at least 40% pension",
      "₹8 lakh or less: take it all",
      "₹8-12 lakh: ₹6 lakh now, rest over 6+ years (or the split above)",
      "All Citizen: also counts as normal exit after 15 years in NPS",
    ],
  },
  {
    icon: "hourglass",
    title: "Leaving early",
    lines: [
      "Before 60 (or 15 years): up to 20% cash, at least 80% pension",
      "₹5 lakh or less: take it all",
      "No minimum lock-in any more",
    ],
  },
  {
    icon: "house",
    title: "Partial withdrawal",
    lines: [
      "Up to 25% of your own contributions (not employer money, not returns)",
      "Next time: 25% of what you put in since the last one",
      "Before 60: at most 4, at least 4 years apart",
      "After 60: any number, 3 years apart",
      "For: children's education/marriage, house (once), medical treatment, a loan against NPS",
    ],
  },
  {
    icon: "wallet",
    title: "Tier II",
    lines: ["No lock-in: withdraw any amount, any time", "No special tax break: gains are taxed as income"],
  },
  {
    icon: "umbrella",
    title: "Stay invested",
    lines: ["You can keep NPS going (and even join) up to age 85", "The annuity can be bought later too"],
  },
];

const TAX_ROWS: Array<{ what: string; tax: string; dot: string }> = [
  { what: "Cash at exit, up to 60% of corpus", tax: "Tax-free", dot: "🟢" },
  { what: "Cash at exit above 60% (the extra 20%)", tax: "Taxed at your slab", dot: "🔴" },
  { what: "Monthly pension from the annuity", tax: "Taxed as income each year", dot: "🟡" },
  { what: "Money that buys the annuity", tax: "Not taxed when bought", dot: "🟢" },
  { what: "Partial withdrawal (within 25%)", tax: "Tax-free", dot: "🟢" },
  { what: "Tier II withdrawal", tax: "Gains taxed as income", dot: "🟡" },
];

/** Withdrawals tab: what you can take out now, your history, and the rules in plain words. */
export function WithdrawalsPanel({ base, entries }: { base: PlanBase; entries: NpsEntryRow[] }) {
  const { plan, setPlan } = useNpsPlan();
  const m = usePlanMath(base, plan, entries);
  const p = m.partial;
  const [open, setOpen] = useState(false);
  const withdrawals = entries.filter((e) => e.withdrawal > 0).reverse();
  const total = withdrawals.reduce((s, e) => s + e.withdrawal, 0);
  const valueBefore = (e: NpsEntryRow) => e.current_value + e.withdrawal;
  const limits = partialLimitsByMonth(entries, plan.ownSharePct);

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Partial withdrawal right now">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <RuleIcon name="house" />
            <div className="min-w-0">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Partial withdrawal right now</h2>
              <div className="mt-1 text-[32px] font-semibold leading-none tabular-nums">{p.allowedNow ? money(p.limit) : "Not yet"}</div>
              <p className="mt-1.5 text-xs text-muted">
                {p.allowedNow
                  ? `25% of ${money(p.ownSinceLast)} of your own contributions${p.history.length ? " since the last one" : ""} · tax-free`
                  : `${p.blockedBy}${p.nextAllowedMonth ? `, from ${monthLabel(p.nextAllowedMonth)}` : ""}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
          >
            − Record a withdrawal
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs text-muted">Used before 60</div>
            <div className="mt-2 flex items-center gap-2" aria-label={`${p.usedBefore60} of ${PARTIAL_MAX_BEFORE_60} used`}>
              {Array.from({ length: PARTIAL_MAX_BEFORE_60 }, (_, i) => (
                <span key={i} className="nps-dot" data-used={i < p.usedBefore60} />
              ))}
              <span className="text-sm font-semibold tabular-nums">
                {p.usedBefore60} of {PARTIAL_MAX_BEFORE_60}
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">Last partial withdrawal</div>
            <div className="mt-1 text-sm font-semibold">{p.history.length ? monthLabel(p.history[p.history.length - 1].month) : "None yet"}</div>
          </div>
          <label className="text-xs text-muted">
            Your own share of contributions %
            <input
              className={`mt-1 ${inputCls}`}
              type="number"
              min="0"
              max="100"
              value={plan.ownSharePct}
              onChange={(e) => setPlan({ ownSharePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
            />
            <span className="mt-1 block text-[11px]">Lower it if part is your employer&apos;s money (that doesn&apos;t count).</span>
          </label>
        </div>
      </section>

      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Withdrawal history">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Your withdrawals</h2>
          <span className="text-xs text-muted">{withdrawals.length ? `${money(total)} taken out in all` : "Nothing taken out yet"}</span>
        </div>
        {withdrawals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border-strong p-4 text-sm text-muted">
            🌱 Nothing taken out, your sapling keeps every leaf. When you take money out, record it here (or in a month&apos;s Edit) and net invested, gain, XIRR, Net Worth and projections all recalculate.
          </p>
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="px-1 py-2 font-medium">Month</th>
                  <th scope="col" className="px-1 py-2 font-medium">Type</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Amount</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Share of NPS</th>
                  <th scope="col" className="px-1 py-2 font-medium">Check</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((e) => {
                  const share = valueBefore(e) > 0 ? (e.withdrawal / valueBefore(e)) * 100 : 0;
                  return (
                    <tr key={e.id} className="border-t border-row-border">
                      <td className="px-1 py-2">{monthLabel(e.month)}</td>
                      <td className="px-1 py-2">{e.withdrawal_kind ? WITHDRAWAL_KIND_LABEL[e.withdrawal_kind] : <span className="text-muted">Not set (Edit the month)</span>}</td>
                      <td className="px-1 py-2 text-right tabular-nums">{money(e.withdrawal)}</td>
                      <td className="px-1 py-2 text-right tabular-nums">{share.toFixed(1)}%</td>
                      <td className="px-1 py-2 text-xs">
                        {e.withdrawal_kind === "partial"
                          ? e.withdrawal <= (limits.get(e.month) ?? 0) + 0.5
                            ? "🟢 Within the 25% limit"
                            : `🔴 Above the limit of ${money(limits.get(e.month) ?? 0)}`
                          : e.withdrawal_kind
                            ? "🟢 Recorded"
                            : "🟡 Pick a type"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-label="NPS withdrawal rules">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">The rules, in plain words</h2>
          <span className="text-[11px] text-muted">{NPS_RULES_SOURCE}</span>
        </div>
        <div className="mj-stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {RULES.map((r) => (
            <article key={r.title} className="mj-wealth-card mj-card-hover nps-rule-card rounded-2xl border p-4">
              <div className="flex items-center gap-3">
                <RuleIcon name={r.icon} />
                <h3 className="font-serif text-lg font-semibold">{r.title}</h3>
              </div>
              <ul className="mt-3 flex flex-col gap-1.5 text-[13px] text-muted">
                {r.lines.map((l) => (
                  <li key={l} className="flex gap-2">
                    <span className="text-gold" aria-hidden="true">•</span>
                    {l}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
          <article className="mj-wealth-card nps-rule-card mt-3 rounded-2xl border p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <RuleIcon name="receipt" />
            <h3 className="font-serif text-lg font-semibold">Tax on what you take out</h3>
          </div>
          <table className="mt-3 w-full text-[13px] md:text-sm">
            <tbody>
              {TAX_ROWS.map((t) => (
                <tr key={t.what} className="border-t border-row-border first:border-t-0">
                  <td className="py-2 pr-2 text-muted">{t.what}</td>
                  <td className="py-2 text-right sm:whitespace-nowrap">
                    {t.dot} {t.tax}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
        <p className="mt-3 px-1 text-[11px] leading-relaxed text-muted">
          🟢 tax-free · 🟡 taxed as income · 🔴 taxed at slab on top of your income. Rules as of the PFRDA amendment notified 16 Dec 2025; the tax on cash above 60% and on money paid out in instalments (SUR) still awaits a CBDT clarification. Check with your CRA (Protean / KFintech / CAMS) or a CA before you withdraw.
        </p>
      </section>

      {open && <WithdrawalModal entries={entries} partial={p} onClose={() => setOpen(false)} />}
    </>
  );
}
