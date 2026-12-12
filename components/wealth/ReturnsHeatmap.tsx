import type { ReturnsYear } from "@/lib/wealth-insights";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** One decimal, never "-0.0". */
function fmt(p: number): string {
  const r = Math.round(p * 10) / 10;
  return r === 0 ? "0.0" : `${r > 0 ? "+" : ""}${r.toFixed(1)}`;
}

function cellStyle(p: number | null): React.CSSProperties {
  if (p == null) return { background: "var(--color-panel-alt)" };
  const a = Math.min(1, Math.abs(p) / 6) * 0.75 + 0.12;
  return { background: p >= 0 ? `rgba(61, 190, 122, ${a})` : `rgba(240, 106, 98, ${a})` };
}

/** Month-by-month market return (your own money taken out), like a fund factsheet's calendar returns. */
export function ReturnsHeatmap({ years }: { years: ReturnsYear[] }) {
  if (!years.length) return null;
  const all = years.flatMap((y) => y.months.filter((m): m is number => m != null));
  const best = Math.max(...all);
  const worst = Math.min(...all);
  const positive = all.filter((m) => m >= 0).length;
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Monthly returns">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Monthly returns</h2>
        <span className="text-xs text-muted">
          🟢 {positive} up · 🔴 {all.length - positive} down · best {best.toFixed(1)}% · worst {worst.toFixed(1)}%
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-separate border-spacing-1 text-center text-xs tabular-nums">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="w-14 text-left font-medium">Year</th>
              {MONTHS.map((m, i) => (
                <th scope="col" key={i} className="font-medium">
                  {m}
                </th>
              ))}
              <th scope="col" className="w-16 font-medium">Year</th>
            </tr>
          </thead>
          <tbody>
            {years.map((y) => (
              <tr key={y.year}>
                <td className="text-left font-semibold">{y.year}</td>
                {y.months.map((p, i) => (
                  <td
                    key={i}
                    className="mj-heat-cell h-9 rounded-md text-[11px] font-medium text-text"
                    style={cellStyle(p)}
                    title={p == null ? `${MONTH_NAMES[i]} ${y.year}: no figure` : `${MONTH_NAMES[i]} ${y.year}: ${p.toFixed(2)}%`}
                  >
                    {p == null ? "" : fmt(p)}
                  </td>
                ))}
                <td className={`font-semibold ${y.total == null ? "text-muted" : y.total >= 0 ? "text-pos" : "text-neg"}`}>
                  {y.total == null ? "—" : `${y.total >= 0 ? "+" : ""}${y.total.toFixed(1)}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        The market&apos;s move each month, with that month&apos;s own investment taken out. Year = months compounded.
      </p>
    </section>
  );
}
