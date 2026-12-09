import Link from "next/link";
import { compactInr } from "@/lib/format-compact-inr";
import type { NetWorthBreakdownRow } from "@/lib/net-worth-stats";

const COLORS = ["#c9a24a", "#5b8dbe", "#3dbe7a", "#b5527a", "#c46a2b", "#7a5cc8"];

/** Who holds what: a donut of current value by profile / NPS, with gain and XIRR per slice. */
export function AllocationDonut({ rows }: { rows: NetWorthBreakdownRow[] }) {
  const live = rows.filter((r) => r.currentValue > 0);
  const total = live.reduce((s, r) => s + r.currentValue, 0);
  if (!total) return null;
  const R = 60;
  const C = 2 * Math.PI * R;
  const lens = live.map((r) => (r.currentValue / total) * C);
  const offsets = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Allocation">
      <h2 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Who holds what</h2>
      <div className="flex flex-wrap items-center gap-6">
        <svg viewBox="0 0 160 160" className="h-40 w-40 shrink-0 -rotate-90" role="img" aria-label="Allocation by holder">
          <circle cx="80" cy="80" r={R} fill="none" stroke="var(--color-border)" strokeWidth="22" />
          {live.map((r, i) => {
            const len = lens[i];
            return (
              <circle
                key={r.name}
                cx="80"
                cy="80"
                r={R}
                fill="none"
                stroke={COLORS[rows.indexOf(r) % COLORS.length]}
                strokeWidth="22"
                strokeDasharray={`${Math.max(0, len - 2)} ${C}`}
                strokeDashoffset={-offsets[i]}
                className="mj-donut-seg"
                style={{ animationDelay: `${i * 120}ms` }}
              />
            );
          })}
          <text x="80" y="76" transform="rotate(90 80 80)" textAnchor="middle" className="fill-current font-serif text-[18px] font-semibold">
            {compactInr(total)}
          </text>
          <text x="80" y="96" transform="rotate(90 80 80)" textAnchor="middle" className="fill-[var(--color-muted)] text-[10px]">
            combined
          </text>
        </svg>
        <ul className="flex min-w-[220px] flex-1 flex-col gap-2.5">
          {live.map((r) => (
            <li key={r.name}>
              <Link href={r.href} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-panel-alt">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLORS[rows.indexOf(r) % COLORS.length] }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {r.name} <span className="text-xs text-muted">{r.kind === "mutual_fund" ? "Mutual Fund" : "NPS"}</span>
                  </span>
                  <span className="block text-xs text-muted">
                    {((r.currentValue / total) * 100).toFixed(1)}% · gain{" "}
                    <span className={r.gainAbs >= 0 ? "text-pos" : "text-neg"}>{compactInr(r.gainAbs)}</span>
                    {r.xirrPct != null ? ` · ${r.xirrPct.toFixed(1)}% XIRR` : ""}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">{compactInr(r.currentValue)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
