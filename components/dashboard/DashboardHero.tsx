"use client";

import Link from "next/link";
import { Carousel } from "@/components/Carousel";
import { CountUp } from "@/components/CountUp";
import type { BusinessEarnings } from "@/lib/business-earnings-data";
import type { TopSector } from "@/lib/dashboard-data";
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

const STAGE_WORD: Record<number, string> = {
  1: "Basing",
  2: "Uptrend",
  3: "Topping",
  4: "Downtrend",
};

function textClass(stage: number | null): string {
  if (stage === 2) return "text-pos";
  if (stage === 1) return "text-stage1";
  if (stage === 3 || stage === 4) return "text-neg";
  return "text-muted";
}

function MarketMood({ label, regime }: { label: string; regime: MarketRegime }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotClass(regime.stage)}`} />
        {label}
      </div>
      <div className={`font-serif text-[34px] font-semibold leading-tight ${textClass(regime.stage)}`}>
        {regime.stage !== null ? STAGE_WORD[regime.stage] : "—"}
      </div>
      <div className="text-xs text-muted">{regime.stage !== null ? `Stage ${regime.stage}` : "Waiting for prices"}</div>
    </div>
  );
}

function SlideLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold uppercase tracking-wider text-muted">{children}</div>;
}

function pnlClass(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

/**
 * Single hero entry point above the card grid (one number should earn the
 * eye first). Slide 1 is the market mood - both regimes in words plus the
 * strongest sector, the go/no-go read. Slide 2 is the business P&L
 * headline, slide 3 the next Family Vault due date (only when there is
 * one). Every figure here is also on the page below - a glance, not new data.
 */
export function DashboardHero({
  topSector,
  earnings,
  nextReminder,
}: {
  topSector: TopSector | null;
  earnings: { IN: BusinessEarnings; US: BusinessEarnings };
  nextReminder: VaultReminder | null;
}) {
  const { india, us } = useMarketRegimes();

  const slides = [
    <div key="mood" className="flex flex-wrap items-end justify-between gap-6 px-6 py-5">
      <div className="flex flex-wrap gap-10">
        <MarketMood label="India market" regime={india} />
        <MarketMood label="US market" regime={us} />
      </div>
      <Link href="/sectors" prefetch={false} className="group min-w-0">
        <SlideLabel>Strongest sector</SlideLabel>
        <div className="truncate font-serif text-[26px] font-semibold leading-tight text-gold-light group-hover:text-gold-hover">
          {topSector ? topSector.sector : "None yet"}
        </div>
        <div className="text-xs text-muted group-hover:text-text">
          {topSector ? `${topSector.market === "IN" ? "India" : "US"} · open Sectors →` : "Needs a few weeks of sector boards →"}
        </div>
      </Link>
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
