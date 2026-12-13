import { QUADRANT_INFO, QUADRANT_ORDER } from "@/lib/sector-compass";
import type { SectorSummary as Summary } from "@/lib/sector-summary";

const TONE: Record<"pos" | "warn" | "neg" | "muted", { text: string; bar: string }> = {
  pos: { text: "text-pos", bar: "var(--color-pos)" },
  warn: { text: "text-warn", bar: "var(--color-warn)" },
  neg: { text: "text-neg", bar: "var(--color-neg)" },
  muted: { text: "text-muted", bar: "var(--color-muted)" },
};

/**
 * The one-glance answer at the top of Sectors: a plain sentence, then how
 * many sectors sit in each compass box with one thin bar of the split.
 */
export function SectorSummary({ summary, weekEnding }: { summary: Summary; weekEnding: string }) {
  const { counts, total, headline } = summary;
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-7" aria-label="This week in one line">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">This week</p>
        <p className="text-xs text-muted">Sector board · week ending {new Date(`${weekEnding}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</p>
      </div>
      <p className="mt-2 font-serif text-xl leading-snug sm:text-2xl">{headline}</p>

      {total > 0 && (
        <>
          <div className="mt-5 flex h-1.5 overflow-hidden rounded-full bg-panel-alt" role="img" aria-label={QUADRANT_ORDER.map((q) => `${QUADRANT_INFO[q].label} ${counts[q]}`).join(", ")}>
            {QUADRANT_ORDER.map((q, i) => (
              <span
                key={q}
                className="sx-split h-full"
                style={{ width: `${(counts[q] / total) * 100}%`, background: TONE[QUADRANT_INFO[q].tone].bar, opacity: q === "weakening" ? 0.55 : 1, animationDelay: `${i * 80}ms` }}
              />
            ))}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {QUADRANT_ORDER.map((q) => {
              const info = QUADRANT_INFO[q];
              return (
                <div key={q} className="min-w-0">
                  <dt className={`text-xs font-medium ${TONE[info.tone].text}`}>{info.label}</dt>
                  <dd className="mt-0.5 text-2xl font-semibold tabular-nums">
                    {counts[q]}
                    <span className="ml-1 text-xs font-normal text-muted">{counts[q] === 1 ? "sector" : "sectors"}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </section>
  );
}
