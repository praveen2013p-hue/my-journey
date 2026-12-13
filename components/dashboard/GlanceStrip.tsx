"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CountUp } from "@/components/CountUp";
import type { BusinessEarnings } from "@/lib/business-earnings-data";
import type { TopSector } from "@/lib/dashboard-data";
import { formatPct } from "@/lib/format-money";
import type { MarketRegime } from "@/lib/regime";
import { useMarketRegimes } from "@/lib/use-regime";
import type { VaultReminder } from "@/lib/vault/reminders";

const STAGE_WORD: Record<number, string> = { 1: "Basing", 2: "Uptrend", 3: "Topping", 4: "Downtrend" };

function stageTone(stage: number | null): string {
  if (stage === 2) return "text-pos";
  if (stage === 1) return "text-stage1";
  if (stage === 3 || stage === 4) return "text-neg";
  return "text-muted";
}

function stageDot(stage: number | null): string {
  if (stage === 2) return "bg-pos";
  if (stage === 1) return "bg-stage1";
  if (stage === 3 || stage === 4) return "bg-neg";
  return "bg-border-strong";
}

function pnlTone(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-text";
}

function Tile({ href, label, children, foot }: { href: string; label: string; children: ReactNode; foot: ReactNode }) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="mj-glance group relative flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-border bg-panel p-5 transition-colors hover:border-gold-border"
    >
      <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted group-hover:text-gold-light">{label}</span>
      <div className="min-w-0">{children}</div>
      <div className="truncate text-xs text-muted group-hover:text-text">{foot}</div>
    </Link>
  );
}

function BusinessTile({ market, earnings }: { market: "IN" | "US"; earnings: BusinessEarnings }) {
  const started = earnings.netContributions !== 0 || earnings.equity !== 0;
  return (
    <Tile
      href={market === "IN" ? "/in-market-business" : "/us-market-business"}
      label={market === "IN" ? "India business" : "US business"}
      foot={started ? "Profit incl. open trades →" : "Add a deposit to start →"}
    >
      <CountUp
        value={earnings.totalPnl}
        format={market}
        className={`block truncate font-serif text-[34px] font-semibold leading-none tabular-nums ${pnlTone(earnings.totalPnl)}`}
      />
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full border border-border-strong px-2 py-0.5 text-muted">
          {earnings.xirrPct !== null ? (
            <>
              <b className={pnlTone(earnings.xirrPct)}>{formatPct(earnings.xirrPct)}</b> a year
            </>
          ) : (
            "Yearly return —"
          )}
        </span>
      </div>
    </Tile>
  );
}

function MoodLine({ flag, regime }: { flag: string; regime: MarketRegime }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="flex items-center gap-2 text-xs text-muted">
        <span className={`inline-block h-2 w-2 rounded-full ${stageDot(regime.stage)}`} />
        {flag}
      </span>
      <span className={`font-serif text-[22px] font-semibold leading-tight ${stageTone(regime.stage)}`}>
        {regime.stage !== null ? STAGE_WORD[regime.stage] : "—"}
      </span>
    </div>
  );
}

/**
 * Four tiles right under the net worth card: both trading businesses, the
 * market mood and the next Family Vault due date. Replaced a three-slide
 * carousel (Dec 2026), which hid two of its three numbers at any moment.
 */
export function GlanceStrip({
  india,
  us,
  topSector,
  nextReminder,
}: {
  india: BusinessEarnings;
  us: BusinessEarnings;
  topSector: TopSector | null;
  nextReminder: VaultReminder | null;
}) {
  const regimes = useMarketRegimes();
  return (
    <section aria-label="At a glance" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <BusinessTile market="IN" earnings={india} />
      <BusinessTile market="US" earnings={us} />
      <Tile
        href="/sectors"
        label="Market mood"
        foot={topSector ? `Strongest sector: ${topSector.sector} (${topSector.market === "IN" ? "India" : "US"}) →` : "Open Sectors →"}
      >
        <div className="flex flex-col gap-1">
          <MoodLine flag="India" regime={regimes.india} />
          <MoodLine flag="US" regime={regimes.us} />
        </div>
      </Tile>
      <Tile
        href="/vault"
        label="Next in Family Vault"
        foot={nextReminder ? `${nextReminder.title} · ${nextReminder.institution}` : "Premiums, EMIs and maturities show here →"}
      >
        {nextReminder ? (
          <div className="flex items-baseline gap-2">
            <span
              className={`font-serif text-[34px] font-semibold leading-none tabular-nums ${
                nextReminder.daysUntilDue <= 7 ? "text-neg" : nextReminder.daysUntilDue <= 15 ? "text-warn" : "text-gold-light"
              }`}
            >
              {nextReminder.daysUntilDue === 0 ? "Today" : nextReminder.daysUntilDue}
            </span>
            {nextReminder.daysUntilDue > 0 && (
              <span className="text-sm text-muted">day{nextReminder.daysUntilDue === 1 ? "" : "s"} to go</span>
            )}
          </div>
        ) : (
          <span className="font-serif text-[26px] font-semibold leading-none text-pos">All clear</span>
        )}
      </Tile>
    </section>
  );
}
