"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PageTitleText } from "@/components/LabelsProvider";

/*
 * Personal Space's own header: title + section rail in one card, so the
 * top of the page reads as one piece with the colourful section heroes
 * below it. The card's glow and emblem take the active section's colour
 * (Travel blue, Dream violet, Financial Plan green ...), and a gold bar
 * slides under the chosen section. Pure presentation - which tabs exist
 * and what they open is still decided by PersonalSpaceTabs.
 */

export type MastheadTab<K extends string> = {
  key: K;
  label: string;
};

const LOOK: Record<string, { glyph: string; accent: string }> = {
  home: { glyph: "⌂", accent: "#c9a24a" },
  next_action: { glyph: "➜", accent: "#e08a4f" },
  travel: { glyph: "✈", accent: "#3b8fd0" },
  books: { glyph: "❧", accent: "#b07a45" },
  wishlist: { glyph: "♡", accent: "#d9708f" },
  dream: { glyph: "✦", accent: "#a466c9" },
  life: { glyph: "✎", accent: "#d6b25e" },
  financial_plan: { glyph: "₹", accent: "#2f9e6e" },
  habits: { glyph: "◉", accent: "#e0a63c" },
  things_to_experience: { glyph: "✺", accent: "#4fb3a9" },
  year_in_review: { glyph: "◷", accent: "#c9a24a" },
};

export function PersonalSpaceMasthead<K extends string>({
  tabs,
  active,
  onChoose,
}: {
  tabs: MastheadTab<K>[];
  active: K;
  onChoose: (key: K) => void;
}) {
  const look = LOOK[active] ?? LOOK.home;
  const railRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);

  // Slide the gold bar under the active section and keep it in view on
  // narrow screens where the rail scrolls sideways.
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const measure = () => {
      const el = rail.querySelector<HTMLElement>(`[data-key="${active}"]`);
      if (!el) return;
      setBar({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const el = rail.querySelector<HTMLElement>(`[data-key="${active}"]`);
    if (el && rail.scrollWidth > rail.clientWidth) {
      rail.scrollTo({
        left: el.offsetLeft - rail.clientWidth / 2 + el.offsetWidth / 2,
        behavior: "smooth",
      });
    }
    const ro = new ResizeObserver(measure);
    ro.observe(rail);
    return () => ro.disconnect();
  }, [active]);

  return (
    <header
      className="ps-masthead relative overflow-hidden rounded-2xl border"
      style={{ ["--ps-accent" as string]: look.accent }}
    >
      <span
        key={active}
        aria-hidden="true"
        className="ps-masthead-emblem pointer-events-none absolute select-none"
      >
        {look.glyph}
      </span>

      <div className="relative flex flex-wrap items-end justify-between gap-3 px-6 pb-4 pt-6 sm:px-8">
        <div className="min-w-0">
          <p className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-light">
            <span className="h-px w-6 bg-gold/70" aria-hidden="true" />
            Journals
          </p>
          <h1 className="font-serif text-[34px] font-semibold leading-[1.05] tracking-[-0.3px] sm:text-[40px]">
            <PageTitleText title="Personal Space" />
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Your books, your travels, your goals - how you see things right now.
          </p>
        </div>
      </div>

      <nav aria-label="Personal Space sections" className="relative border-t border-white/[0.06]">
        <div
          ref={railRef}
          role="tablist"
          className="ps-masthead-rail relative flex overflow-x-auto px-3 sm:px-5"
        >
          {tabs.map((t) => {
            const on = t.key === active;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                data-key={t.key}
                onClick={() => onChoose(t.key)}
                className={`ps-masthead-tab flex flex-auto shrink-0 items-center justify-center gap-1 whitespace-nowrap px-2.5 py-3 text-sm font-medium transition-colors duration-200 ${
                  on ? "text-gold-light" : "text-muted hover:text-text"
                }`}
              >
                <span aria-hidden="true" className="ps-masthead-glyph text-[13px] leading-none">
                  {(LOOK[t.key] ?? LOOK.home).glyph}
                </span>
                {t.label}
              </button>
            );
          })}
          {bar && (
            <span
              aria-hidden="true"
              className="ps-masthead-bar pointer-events-none absolute bottom-0 h-[2px] rounded-full"
              style={{ transform: `translateX(${bar.left}px)`, width: bar.width }}
            />
          )}
        </div>
      </nav>
    </header>
  );
}
