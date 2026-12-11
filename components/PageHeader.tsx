import type { ReactNode } from "react";
import { PageTitleText } from "./LabelsProvider";

/*
 * Every page's header is a small "hero" band in the same spirit as
 * Personal Space: a section eyebrow, a large serif title, a soft gold glow
 * and a faint emblem. Section names come from the sidebar's own groups, so
 * no page has to pass anything new.
 */
const SECTIONS: Record<string, { eyebrow: string; emblem: string }> = {
  Dashboard: { eyebrow: "Overview", emblem: "◈" },
  Breakouts: { eyebrow: "Scanner", emblem: "↗" },
  Pullbacks: { eyebrow: "Scanner", emblem: "↘" },
  Sectors: { eyebrow: "Scanner", emblem: "◔" },
  Watchlist: { eyebrow: "Scanner", emblem: "☆" },
  "Alert Rules": { eyebrow: "Scanner", emblem: "◎" },
  "US Market Business": { eyebrow: "Trading", emblem: "$" },
  "Indian Market Business": { eyebrow: "Trading", emblem: "₹" },
  Zerodha: { eyebrow: "Trading", emblem: "◭" },
  "Net Worth": { eyebrow: "Investment", emblem: "₹" },
  "Mutual Funds": { eyebrow: "Investment", emblem: "◷" },
  NPS: { eyebrow: "Investment", emblem: "⌂" },
  "Personal Space": { eyebrow: "Journals", emblem: "❦" },
  "Family Vault": { eyebrow: "Family", emblem: "⛨" },
  Settings: { eyebrow: "Preferences", emblem: "⚙" },
};

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Overrides the section name shown above the title. */
  eyebrow?: string;
}) {
  const section = SECTIONS[title];
  const label = eyebrow ?? section?.eyebrow;
  return (
    <header className="mj-page-hero relative flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-2xl border px-6 py-6 sm:px-8">
      {section && (
        <span aria-hidden="true" className="mj-page-hero-emblem pointer-events-none absolute select-none font-serif">
          {section.emblem}
        </span>
      )}
      <div className="relative min-w-0">
        {label && (
          <p className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-light">
            <span className="h-px w-6 bg-gold/70" aria-hidden="true" />
            {label}
          </p>
        )}
        <h1 className="font-serif text-[34px] font-semibold leading-[1.05] tracking-[-0.3px] sm:text-[40px]">
          <PageTitleText title={title} />
        </h1>
        {subtitle && <div className="mt-1.5 text-sm text-muted">{subtitle}</div>}
      </div>
      {actions && <div className="relative flex flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export function PhaseStub({ title, phase, note }: { title: string; phase: number; note: string }) {
  return (
    <div className="rounded-xl border border-border bg-panel p-6">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
        Coming in Phase {phase}
      </h2>
      <p className="text-sm text-muted">{note}</p>
      <p className="mt-1 text-xs text-muted">({title} — see BRIEF.md for the full spec of this page.)</p>
    </div>
  );
}
