"use client";

import { useState } from "react";
import { Chip } from "@/components/Chip";
import type { PfEntryRow } from "@/lib/db/schema-types";
import { formatMoney } from "@/lib/format-money";
import { fyLabel, type PfMonthRow } from "@/lib/provident-fund";
import { EntryModal } from "./EntryModal";

const money = (n: number) => formatMoney("IN", n);
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const label = (m: string) => `${SHORT[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const th = "whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted";
const td = "whitespace-nowrap px-3 py-2.5 text-right tabular-nums";

const KIND_LABEL: Record<PfEntryRow["kind"], string> = { contribution: "Contribution", withdrawal: "Withdrawal", opening_balance: "Opening" };

/** Month-wise view of one financial year at a time, newest year first, with every entry editable. */
export function MonthTable({ months, entries, currentMonth }: { months: PfMonthRow[]; entries: PfEntryRow[]; currentMonth: string }) {
  const fys = [...new Set(months.map((m) => m.fyStart))].reverse();
  const [fy, setFy] = useState(fys[0]);
  const rows = months.filter((m) => m.fyStart === fy);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const sum = (f: (m: PfMonthRow) => number) => rows.reduce((s, m) => s + f(m), 0);
  const last = rows[rows.length - 1];

  return (
    <section className="rounded-2xl border border-border bg-panel shadow-md" aria-label="Month-wise PF">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Month by month</h2>
          <p className="mt-1 text-xs text-muted">Interest each month on the balance, added to your PF at the end of March.</p>
        </div>
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Financial year">
          {fys.map((y) => (
            <button
              key={y}
              type="button"
              role="tab"
              aria-selected={y === fy}
              onClick={() => setFy(y)}
              className={`min-h-[36px] shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors ${
                y === fy ? "border-gold bg-gold text-bg" : "border-border-strong text-muted hover:border-gold-border hover:text-gold-light"
              }`}
            >
              {fyLabel(y)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${th} sticky left-0 bg-panel text-left`}>Month</th>
              <th scope="col" className={`${th} text-right`}>You</th>
              <th scope="col" className={`${th} text-right`}>Company</th>
              <th scope="col" className={`${th} text-right`}>Withdrawn</th>
              <th scope="col" className={`${th} text-right`}>Interest</th>
              <th scope="col" className={`${th} text-right`}>Interest so far</th>
              <th scope="col" className={`${th} text-right`}>Balance</th>
              <th scope="col" className={`${th} text-left`}>Entries</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const isNow = m.month === currentMonth;
              const march = m.month.endsWith("-03-01");
              const rowTone = m.withdrawal > 0 ? "bg-neg-wash" : isNow ? "bg-gold-wash" : "";
              return (
                <tr key={m.month} className={`border-b border-border/50 ${rowTone}`}>
                  <td className={`sticky left-0 whitespace-nowrap border-l-2 bg-panel px-3 py-2.5 text-left font-medium ${m.withdrawal > 0 ? "border-l-neg" : isNow ? "border-l-gold" : "border-l-transparent"}`}>
                    {label(m.month)}
                    {isNow && <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-gold-light">Now</span>}
                  </td>
                  <td className={td}>{m.employee + m.broughtIn > 0 ? money(m.employee + m.broughtIn) : <span className="text-muted">—</span>}</td>
                  <td className={td}>{m.employer > 0 ? money(m.employer) : <span className="text-muted">—</span>}</td>
                  <td className={`${td} ${m.withdrawal > 0 ? "font-semibold text-neg" : "text-muted"}`}>
                    {m.withdrawal > 0 ? `−${money(m.withdrawal)}` : "—"}
                    {m.withdrawalCapped && <span className="ml-1 text-[11px]" title="More than the balance was entered - only what was there is counted">⚠</span>}
                  </td>
                  <td className={`${td} text-pos`}>+{money(m.interest)}</td>
                  <td className={td}>
                    {march && m.credited > 0 ? <Chip variant="gold">+{money(m.credited)} added</Chip> : <span className="text-muted">{money(m.interestFySoFar)}</span>}
                  </td>
                  <td className={`${td} font-semibold`} title={`Passbook balance ${money(m.balance)} + interest not yet added`}>{money(m.value)}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {m.entryIds.map((id) => {
                        const e = byId.get(id);
                        if (!e) return null;
                        const amount = e.kind === "withdrawal" ? e.withdrawal_amount : e.employee_amount + e.employer_amount;
                        return (
                          <EntryModal
                            key={id}
                            entry={e}
                            defaultMonth={e.month}
                            trigger={(open) => (
                              <button
                                type="button"
                                onClick={open}
                                className={`min-h-[30px] rounded-md border px-2 text-[11px] font-medium ${
                                  e.kind === "withdrawal" ? "border-neg-border text-neg" : "border-border-strong text-muted"
                                } hover:border-gold-border hover:text-gold-light`}
                                title={e.note ?? undefined}
                              >
                                {KIND_LABEL[e.kind]} {money(amount)} ✎
                              </button>
                            )}
                          />
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="sticky left-0 bg-panel px-3 py-3 text-left">{fyLabel(fy)}</td>
              <td className={td}>{money(sum((m) => m.employee + m.broughtIn))}</td>
              <td className={td}>{money(sum((m) => m.employer))}</td>
              <td className={`${td} ${sum((m) => m.withdrawal) > 0 ? "text-neg" : "text-muted"}`}>
                {sum((m) => m.withdrawal) > 0 ? `−${money(sum((m) => m.withdrawal))}` : "—"}
              </td>
              <td className={`${td} text-pos`}>+{money(sum((m) => m.interest))}</td>
              <td className={td} />
              <td className={td}>{last ? money(last.value) : "—"}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="px-5 py-3 text-[11px] text-muted">
        A month&apos;s contribution earns from the next month. A withdrawal stops earning from its own month. Balance includes interest earned but not yet added. Tap an entry to edit or delete it - everything after it is recalculated.
      </p>
    </section>
  );
}
