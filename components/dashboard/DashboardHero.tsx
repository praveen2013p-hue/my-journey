"use client";

import Link from "next/link";
import type { TriggerCounts } from "@/lib/dashboard-data";
import type { MarketRegime } from "@/lib/regime";
import { useMarketRegimes } from "@/lib/use-regime";

function dotClass(stage: number | null): string {
  if (stage === 2) return "bg-pos";
  if (stage === 1) return "bg-stage1";
  if (stage === 3 || stage === 4) return "bg-neg";
  return "bg-border-strong";
}

function RegimeDot({ label, regime }: { label: string; regime: MarketRegime }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full ${dotClass(regime.stage)}`}
      />
      <span className="text-xs text-muted">{label}</span>
      <span className="text-xs font-semibold">
        {regime.stage !== null ? `Stage ${regime.stage}` : "—"}
      </span>
    </div>
  );
}

function totalFor(triggers: TriggerCounts): number {
  const breakouts =
    triggers.breakout.IN.A +
    triggers.breakout.IN.B +
    triggers.breakout.IN.C +
    triggers.breakout.US.A +
    triggers.breakout.US.B +
    triggers.breakout.US.C;
  const pullbacks = triggers.pullback.IN + triggers.pullback.US;
  return breakouts + pullbacks;
}

/**
 * Single hero entry point above the equal-weight card grid (design review
 * feedback: a dashboard of same-size tiles has no visual hierarchy - one
 * number should earn the eye first). Picks the one figure that answers
 * "do I need to look at anything this week" - total new signals - and pairs
 * it with the regime dots, since those two together are the actual
 * go/no-go read before anything else on the page.
 */
export function DashboardHero({
  triggers,
  weekEnding,
}: {
  triggers: TriggerCounts;
  weekEnding: string | null;
}) {
  const { india, us } = useMarketRegimes();
  const total = totalFor(triggers);

  return (
    <section
      className="mj-fade-in flex flex-wrap items-center justify-between gap-6 rounded-xl border border-gold-border bg-gold-wash px-6 py-5"
      aria-label="This week at a glance"
    >
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-muted">
          {weekEnding ? `Week ending ${weekEnding}` : "This week"}
        </div>
        <Link href="/breakouts" className="group flex items-baseline gap-3">
          <span className="font-serif text-[52px] font-semibold leading-none text-gold-light group-hover:text-gold-hover">
            {total}
          </span>
          <span className="text-sm text-muted group-hover:text-text">
            new signal{total === 1 ? "" : "s"} this week
          </span>
        </Link>
      </div>
      <div className="flex flex-col gap-2">
        <RegimeDot label="India ·" regime={india} />
        <RegimeDot label="US ·" regime={us} />
      </div>
    </section>
  );
}
