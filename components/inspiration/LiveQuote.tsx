"use client";

import { useEffect, useState } from "react";
import { istClock, minutesToNextQuote, quoteIndexFor, type IstClock } from "@/lib/inspiration/daily";
import type { InspirationQuote } from "./WelcomeQuote";

/** Waking day used for the "how much of today is left" bar. */
const DAY_START_MIN = 6 * 60;
const DAY_END_MIN = 22 * 60;

function dayLeft(minuteOfDay: number): { pct: number; label: string } {
  const span = DAY_END_MIN - DAY_START_MIN;
  const done = Math.min(span, Math.max(0, minuteOfDay - DAY_START_MIN));
  const pct = Math.round((done / span) * 100);
  const leftMin = span - done;
  if (leftMin <= 0) return { pct: 100, label: "Day done. Rest well, tomorrow is a fresh page." };
  if (done <= 0) return { pct: 0, label: "The day hasn't started yet. Set your intention." };
  const h = Math.floor(leftMin / 60);
  const m = leftMin % 60;
  return { pct, label: `${h ? `${h}h ` : ""}${m}m of today left. Make them count.` };
}

/**
 * The Dashboard's "live" quote (direct ask: "live quotes which inspire me
 * to progress"). It moves to the next quote every hour on its own, the
 * same one on every device for a given hour, and you can flip ahead.
 * Server passes the clock it rendered with so the first paint matches;
 * the browser keeps it ticking after that.
 */
export function LiveQuote({ quotes, initialClock }: { quotes: InspirationQuote[]; initialClock: IstClock }) {
  const [clock, setClock] = useState(initialClock);
  // Manual flips only count for the hour they were made in; a new hour
  // brings its own quote.
  const [flips, setFlips] = useState<{ key: string; n: number }>({ key: "", n: 0 });

  useEffect(() => {
    const tick = () => setClock(istClock(Date.now()));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  if (quotes.length === 0) return null;
  const base = quoteIndexFor(quotes.length, clock.dateKey, clock.hour);
  const hourKey = `${clock.dateKey}T${clock.hour}`;
  const offset = flips.key === hourKey ? flips.n : 0;
  const i = (base + offset) % quotes.length;
  const quote = quotes[i];
  const day = dayLeft(clock.minuteOfDay);
  const nextIn = minutesToNextQuote(clock.minuteOfDay);

  return (
    <section aria-label="Quote of the hour" className="mj-live-quote relative overflow-hidden rounded-2xl border px-6 py-5 sm:px-8 sm:py-6">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-4 right-[340px] hidden select-none lg:block font-serif text-[150px] leading-none text-gold/10"
      >
        &ldquo;
      </span>
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-10">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-gold-light">
            <span className="mj-live-dot inline-block h-2 w-2 rounded-full bg-gold" />
            Live · quote of the hour
          </p>
          <figure key={`${clock.dateKey}-${i}`} className="mj-live-quote-text mt-3">
            <blockquote className="font-serif text-[22px] font-medium leading-snug text-text sm:text-[26px]">
              {quote.text}
            </blockquote>
            {quote.author && (
              <figcaption className="mt-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-gold">
                {quote.author}
              </figcaption>
            )}
          </figure>
        </div>

        <div className="flex shrink-0 flex-col gap-3 lg:w-[300px]">
          <div className="hidden sm:block">
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>Your day</span>
              <span className="tabular-nums text-text">{day.pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border">
              <div className="mj-day-bar h-full rounded-full bg-gradient-to-r from-gold to-gold-hover" style={{ width: `${day.pct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-muted">{day.label}</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="whitespace-nowrap text-xs text-muted">Next quote in {nextIn} min</span>
            <button
              type="button"
              onClick={() => setFlips({ key: hourKey, n: offset + 1 })}
              className="mj-press min-h-[36px] whitespace-nowrap rounded-lg border border-border-strong px-3 text-xs font-semibold text-text hover:border-gold-border hover:text-gold-light"
            >
              Inspire me again ↻
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
