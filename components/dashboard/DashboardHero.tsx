"use client";

import Link from "next/link";
import { Carousel } from "@/components/Carousel";
import { CountUp } from "@/components/CountUp";
import type { BusinessEarnings } from "@/lib/business-earnings-data";
import type { TriggerCounts } from "@/lib/dashboard-data";
import type { MarketRegime } from "@/lib/regime";
import { formatPct } from "@/lib/format-money";
import { useMarketRegimes } from "@/lib/use-regime";
import type { VaultReminder } from "@/lib/vault/reminders";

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

function SlideLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold uppercase tracking-wider text-muted">{children}</div>;
}

function pnlClass(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

/**
 * Single hero entry point above the equal-weight card grid (design review
 * feedback: a dashboard of same-size tiles has no visual hierarchy - one
 * number should earn the eye first). Slide 1 is still that number - total
 * new signals this week next to the regime dots, the go/no-go read. The
 * "premium, with slides" pass (2026-12-09) turned the band into a gentle
 * carousel: slide 2 is the business P&L headline, slide 3 the next Family
 * Vault due date (only when there is one). Every figure here is also on the
 * page below - the slides are a glance, not new data.
 */
export function DashboardHero({
  triggers,
  weekEnding,
  earnings,
  nextReminder,
}: {
  triggers: TriggerCounts;
  weekEnding: string | null;
  earnings: { IN: BusinessEarnings; US: BusinessEarnings };
  nextReminder: VaultReminder | null;
}) {
  const { india, us } = useMarketRegimes();
  const total = totalFor(triggers);

  const slides = [
    <div key="signals" className="flex flex-wrap items-center justify-between gap-6 px-6 py-5">
      <div>
        <SlideLabel>{weekEnding ? `Week ending ${weekEnding}` : "This week"}</SlideLabel>
        <Link href="/breakouts" className="group flex items-baseline gap-3">
          <CountUp
            value={total}
            className="font-serif text-[52px] font-semibold leading-none text-gold-light group-hover:text-gold-hover"
          />
          <span className="text-sm text-muted group-hover:text-text">
            new signal{total === 1 ? "" : "s"} this week
          </span>
        </Link>
      </div>
      <div className="flex flex-col gap-2">
        <RegimeDot label="India ·" regime={india} />
        <RegimeDot label="US ·" regime={us} />
      </div>
    </div>,
    <div key="earnings" className="flex flex-wrap items-end justify-between gap-6 px-6 py-5">
      {(["IN", "US"] as const).map((m) => (
        <Link
          key={m}
          href={m === "IN" ? "/in-market-business" : "/us-market-business"}
          className="group min-w-0"
        >
          <SlideLabel>{m === "IN" ? "India business P&L" : "US business P&L"}</SlideLabel>
          <CountUp
            value={earnings[m].totalPnl}
            format={m}
            className={`font-serif text-[40px] font-semibold leading-none tabular-nums ${pnlClass(earnings[m].totalPnl)}`}
          />
          <div className="mt-1 text-xs text-muted group-hover:text-text">
            {earnings[m].xirrPct !== null ? `${formatPct(earnings[m].xirrPct)} XIRR` : "XIRR —"}
          </div>
        </Link>
      ))}
    </div>,
  ];
  if (nextReminder) {
    slides.push(
      <div key="vault" className="flex flex-wrap items-center justify-between gap-6 px-6 py-5">
        <Link href="/vault" prefetch={false} className="group min-w-0">
          <SlideLabel>Next in Family Vault</SlideLabel>
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-[52px] font-semibold leading-none text-gold-light group-hover:text-gold-hover">
              {nextReminder.daysUntilDue === 0 ? "Today" : <CountUp value={nextReminder.daysUntilDue} />}
            </span>
            {nextReminder.daysUntilDue > 0 && (
              <span className="text-sm text-muted">day{nextReminder.daysUntilDue === 1 ? "" : "s"} to go</span>
            )}
          </div>
          <div className="mt-1 truncate text-sm text-text group-hover:text-gold-light">
            {nextReminder.title}
            <span className="ml-2 text-xs text-muted">{nextReminder.institution}</span>
          </div>
        </Link>
      </div>,
    );
  }

  return (
    <div className="mj-sheen rounded-xl border border-gold-border bg-gold-wash pb-3">
      <Carousel label="This week at a glance" autoplayMs={7000}>
        {slides}
      </Carousel>
    </div>
  );
}
