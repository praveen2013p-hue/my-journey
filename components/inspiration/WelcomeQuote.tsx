"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { greetingFor, istClock, WELCOME_FLAG } from "@/lib/inspiration/daily";

export interface InspirationQuote {
  text: string;
  author: string | null;
}


const DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Asia/Kolkata",
});

/**
 * Welcome popup right after sign-in (direct ask: "a welcome message pop up
 * when i sign in with beautiful quotes"). Shows once per sign-in - the
 * login form leaves a flag in sessionStorage, this clears it on open - so
 * moving between pages or reloading never brings it back. Close with the
 * button, the ×, Esc, or a click outside.
 */
export function WelcomeQuote({
  quotes,
  name,
  todaysWords,
}: {
  quotes: InspirationQuote[];
  name: string | null;
  todaysWords: string[];
}) {
  const [open, setOpen] = useState<{ index: number; greeting: string; dateLabel: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let pending = false;
    try {
      pending = sessionStorage.getItem(WELCOME_FLAG) === "1";
      if (pending) sessionStorage.removeItem(WELCOME_FLAG);
    } catch {
      // Storage blocked (private mode etc.) - just skip the welcome.
    }
    if (!pending || quotes.length === 0) return;
    const now = Date.now();
    // sessionStorage only exists in the browser, so this can't be initial
    // state without a hydration mismatch - same pattern as Sidebar.tsx.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen({
      index: Math.floor(Math.random() * quotes.length),
      greeting: greetingFor(istClock(now).hour),
      dateLabel: DATE_FMT.format(now),
    });
  }, [quotes.length]);

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(() => setOpen(null), 300);
  }, []);

  const index = open?.index ?? null;
  useEffect(() => {
    if (index == null) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, close]);

  if (open == null || index == null) return null;
  const { greeting, dateLabel } = open;
  const quote = quotes[index];
  const words = quote.text.split(/\s+/);

  return (
    <div
      className="mj-welcome-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4"
      data-closing={closing}
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mj-welcome-greeting"
        onClick={(e) => e.stopPropagation()}
        className="mj-welcome-card relative w-full max-w-[680px] overflow-hidden rounded-3xl border px-7 pb-7 pt-8 sm:px-12 sm:pb-10 sm:pt-11"
      >
        <span aria-hidden="true" className="mj-welcome-orb -right-24 -top-24 h-72 w-72" />
        <span
          aria-hidden="true"
          className="mj-welcome-orb -bottom-32 -left-20 h-64 w-64"
          style={{ animationDelay: "-4s" }}
        />
        <span
          aria-hidden="true"
          className="mj-welcome-mark pointer-events-none absolute right-6 top-16 select-none font-serif text-[200px] leading-none sm:right-12 sm:top-14 sm:text-[260px]"
        >
          &ldquo;
        </span>

        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="mj-press absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-border-strong text-lg text-muted hover:border-gold hover:text-gold-light"
        >
          ×
        </button>

        <div className="relative">
          <p className="mj-welcome-late text-[11px] font-semibold uppercase tracking-[0.3em] text-gold-light">
            {dateLabel}
          </p>
          <h2 id="mj-welcome-greeting" className="mj-welcome-late mt-2 font-serif text-[26px] font-semibold leading-tight text-text sm:text-[30px]">
            {greeting}
            {name ? `, ${name}` : ""}.
          </h2>

          <blockquote className="mt-7 font-serif text-[clamp(24px,4.2vw,36px)] font-medium leading-[1.25] text-text">
            {words.map((w, i) => (
              <span key={`${index}-${i}`} className="mj-welcome-word" style={{ animationDelay: `${300 + i * 55}ms` }}>
                {w}
                {i < words.length - 1 ? " " : ""}
              </span>
            ))}
          </blockquote>

          <div
            className="mj-welcome-line mt-7 h-0.5 w-20 bg-gold"
            style={{ animationDelay: `${400 + words.length * 55}ms` }}
          />
          {quote.author && (
            <p
              className="mj-welcome-late mt-4 text-[12px] font-semibold uppercase tracking-[0.18em] text-gold"
              style={{ animationDelay: `${500 + words.length * 55}ms` }}
            >
              {quote.author}
            </p>
          )}

          <div
            className="mj-welcome-late mt-9 flex flex-wrap items-center gap-3"
            style={{ animationDelay: `${600 + words.length * 55}ms` }}
          >
            <button
              ref={primaryRef}
              type="button"
              onClick={close}
              className="mj-press flex min-h-[46px] items-center gap-2 rounded-xl border border-gold bg-gold px-5 font-semibold text-bg hover:bg-gold-hover"
            >
              Begin my day <span aria-hidden="true">→</span>
            </button>
            {quotes.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setOpen({ ...open, index: (index + 1 + Math.floor(Math.random() * (quotes.length - 1))) % quotes.length })
                }
                className="mj-press min-h-[46px] rounded-xl border border-border-strong px-4 text-sm text-muted hover:border-gold-border hover:text-text"
              >
                Another quote
              </button>
            )}
            {todaysWords.length > 0 && (
              <a
                href="#word-of-the-day"
                onClick={close}
                className="text-sm text-muted hover:text-gold-light sm:ml-auto"
              >
                Today&rsquo;s words: <span className="font-semibold text-gold-light">{todaysWords.join(" · ")}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
