import { compactInr } from "@/lib/format-compact-inr";
import type { ContributionMix as Mix } from "@/lib/wealth-insights";

const PARTS: Array<{ key: keyof Omit<Mix, "withdrawn">; label: string; color: string }> = [
  { key: "sip", label: "SIP", color: "#c9a24a" },
  { key: "lumpsum", label: "Lumpsum", color: "#5b8dbe" },
  { key: "stp", label: "STP", color: "#3dbe7a" },
  { key: "other", label: "Other", color: "#8a8a85" },
];

/** Where the money came from: one stacked bar plus the totals. */
export function ContributionMix({ mix, gain }: { mix: Mix; gain: number | null }) {
  const total = PARTS.reduce((s, p) => s + Math.max(0, mix[p.key]), 0);
  if (total <= 0) return null;
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Where the money came from">
      <h2 className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Where the money came from</h2>
      <div className="flex h-4 overflow-hidden rounded-full bg-panel-alt">
        {PARTS.filter((p) => mix[p.key] > 0).map((p) => (
          <span
            key={p.key}
            className="mj-mix-seg h-full"
            style={{ width: `${(mix[p.key] / total) * 100}%`, background: p.color }}
            title={`${p.label}: ${compactInr(mix[p.key])}`}
          />
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PARTS.filter((p) => mix[p.key] > 0).map((p) => (
          <div key={p.key}>
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} /> {p.label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{compactInr(mix[p.key])}</dd>
            <dd className="text-[11px] text-muted">{((mix[p.key] / total) * 100).toFixed(0)}% of money in</dd>
          </div>
        ))}
      </dl>
      {(mix.withdrawn > 0 || gain != null) && (
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted">
          {mix.withdrawn > 0 && <>Withdrawn {compactInr(mix.withdrawn)} · </>}
          {gain != null && (
            <>
              The market added <b className={gain >= 0 ? "text-pos" : "text-neg"}>{compactInr(gain)}</b> on top of the{" "}
              {compactInr(total - mix.withdrawn)} you put in.
            </>
          )}
        </p>
      )}
    </section>
  );
}
