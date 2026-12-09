import Link from "next/link";
import { Chip } from "@/components/Chip";
import { PageTitleText } from "@/components/LabelsProvider";
import type { Market, SignalType } from "@/lib/db/schema-types";

const ZERO_COUNTS: Record<SignalType, Record<Market, number>> = {
  breakout: { IN: 0, US: 0 },
  pullback: { IN: 0, US: 0 },
};

export function BreakoutsTabs({
  active,
  tabCounts = ZERO_COUNTS,
  queryString,
  watchlistCount,
  rulesCount,
}: {
  active: SignalType | "watchlist" | "rules";
  /** Omit on the Watchlist/Rules pages, which don't track breakout/pullback counts. */
  tabCounts?: Record<SignalType, Record<Market, number>>;
  queryString: string;
  watchlistCount?: number;
  rulesCount?: number;
}) {
  const suffix = queryString ? `?${queryString}` : "";

  function label(signalType: SignalType) {
    const counts = tabCounts[signalType];
    return `${counts.IN} India · ${counts.US} US`;
  }

  return (
    <div className="flex gap-1.5 overflow-x-auto border-b border-border" role="tablist">
      <Link
        href={`/breakouts${suffix}`}
        className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 font-semibold ${
          active === "breakout" ? "border-gold text-gold-light" : "border-transparent text-muted hover:text-text"
        }`}
      >
        <PageTitleText title="Breakouts" /> <Chip variant="neutral">{label("breakout")}</Chip>
      </Link>
      <Link
        href={`/pullbacks${suffix}`}
        className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 font-semibold ${
          active === "pullback" ? "border-gold text-gold-light" : "border-transparent text-muted hover:text-text"
        }`}
      >
        <PageTitleText title="Pullbacks" /> <Chip variant="neutral">{label("pullback")}</Chip>
      </Link>
      <Link
        href="/watchlist"
        className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 font-semibold ${
          active === "watchlist" ? "border-gold text-gold-light" : "border-transparent text-muted hover:text-text"
        }`}
      >
        <PageTitleText title="Watchlist" /> {watchlistCount !== undefined && <Chip variant="neutral">{watchlistCount}</Chip>}
      </Link>
      <Link
        href="/alert-rules"
        className={`flex min-h-[44px] items-center gap-2 border-b-2 px-4 font-semibold ${
          active === "rules" ? "border-gold text-gold-light" : "border-transparent text-muted hover:text-text"
        }`}
      >
        Rules {rulesCount !== undefined && <Chip variant="neutral">{rulesCount}</Chip>}
      </Link>
    </div>
  );
}
