import { compactInr } from "@/lib/format-compact-inr";
import type { VaultItemRow } from "@/lib/db/schema-types";
import { buildVaultOverview } from "@/lib/vault/overview";
import { VAULT_CATEGORY_META } from "./category-meta";

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "pos" | "neg" | "gold" }) {
  const cls = tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : tone === "gold" ? "text-gold-light" : "";
  return (
    <div className="rounded-xl border border-border bg-panel-alt/60 px-3.5 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${cls}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

/** Family readiness at a glance, above the vault tabs. Amounts only, never identifiers. */
export function VaultOverviewCard({ items, todayIso }: { items: VaultItemRow[]; todayIso: string }) {
  if (items.length === 0) return null;
  const o = buildVaultOverview(items, todayIso);
  const pct = o.nomineePct;
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Family readiness">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Family readiness</h2>
          <p className="mt-1 text-sm text-muted">
            {items.length} record{items.length === 1 ? "" : "s"} kept safe · what your family would need, at a glance
          </p>
        </div>
        {pct != null && (
          <div className="flex items-center gap-3">
            <div
              className="mj-goal-ring grid h-16 w-16 place-items-center rounded-full"
              style={{ background: `conic-gradient(var(--color-gold) ${pct * 3.6}deg, var(--color-border) 0)` }}
            >
              <span className="grid h-12 w-12 place-items-center rounded-full bg-panel text-sm font-semibold tabular-nums">
                {pct.toFixed(0)}%
              </span>
            </div>
            <div className="max-w-[180px] text-xs text-muted">
              <div className="font-medium text-[var(--color-text)]">Nominees named</div>
              {o.missingNominee.length === 0
                ? "Every policy and account has a nominee."
                : `Missing on ${o.missingNominee
                    .slice(0, 2)
                    .map((i) => i.title)
                    .join(", ")}${o.missingNominee.length > 2 ? ` +${o.missingNominee.length - 2}` : ""}`}
            </div>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Tile label="Life cover" value={compactInr(o.lifeCover)} tone="gold" />
        <Tile label="Health cover" value={compactInr(o.healthCover)} tone="gold" />
        <Tile label="Bank & FDs" value={compactInr(o.deposits)} tone="pos" hint="principal recorded" />
        <Tile label="Loans" value={compactInr(o.loansOutstanding)} tone={o.loansOutstanding ? "neg" : undefined} hint="outstanding" />
        <Tile label="Yearly outgo" value={compactInr(o.yearlyOutgo)} hint="premiums + EMIs" />
      </div>
      {o.upcoming.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Due in the next 60 days</div>
          <ul className="flex flex-wrap gap-2">
            {o.upcoming.slice(0, 6).map(({ item, days }) => (
              <li
                key={item.id}
                className={`rounded-full border px-3 py-1.5 text-xs ${days <= 7 ? "border-neg-border bg-neg-wash text-neg" : "border-gold-border bg-gold-wash text-gold-light"}`}
              >
                <span className="font-medium">{item.title}</span> · {VAULT_CATEGORY_META[item.category].dueDateLabel.toLowerCase()}{" "}
                {days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}
                {item.amount_secondary ? ` · ${compactInr(item.amount_secondary)}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
