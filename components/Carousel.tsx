"use client";

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/**
 * Lightweight slide carousel: native CSS scroll-snap does the sliding (so
 * touch swipe, trackpad and keyboard scrolling all just work), this adds
 * arrows, dots, and an optional gentle autoplay that pauses on hover/focus
 * and is off entirely for reduced-motion users.
 */
export function Carousel({
  children,
  label,
  autoplayMs = 0,
  className = "",
}: {
  children: ReactNode;
  label: string;
  autoplayMs?: number;
  className?: string;
}) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();

  const goTo = useCallback(
    (i: number) => {
      const track = trackRef.current;
      if (!track || count === 0) return;
      const next = ((i % count) + count) % count;
      track.scrollTo({ left: next * track.clientWidth, behavior: reduced ? "auto" : "smooth" });
    },
    [count, reduced],
  );

  // Keep the dots in sync with however the user scrolled (swipe, arrows, keys).
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      setIndex(Math.min(count - 1, Math.max(0, i)));
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, [count]);

  useEffect(() => {
    if (!autoplayMs || reduced || paused || count < 2) return;
    const id = window.setInterval(() => goTo(index + 1), autoplayMs);
    return () => window.clearInterval(id);
  }, [autoplayMs, reduced, paused, count, index, goTo]);

  if (count === 0) return null;

  return (
    <section
      className={`relative ${className}`}
      aria-roledescription="carousel"
      aria-label={label}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") goTo(index + 1);
        if (e.key === "ArrowLeft") goTo(index - 1);
      }}
    >
      <div ref={trackRef} className="mj-carousel-track flex overflow-x-auto" tabIndex={0}>
        {slides.map((slide, i) => (
          <div
            key={i}
            className="w-full flex-none"
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            inert={i !== index}
          >
            {slide}
          </div>
        ))}
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            className="mj-press rounded-full border border-border bg-panel-alt p-1.5 text-muted hover:text-text"
            aria-label="Previous slide"
          >
            <ChevronLeftIcon />
          </button>
          <div className="flex items-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                className={`mj-carousel-dot h-1.5 rounded-full ${i === index ? "w-6 bg-gold" : "w-1.5 bg-border-strong hover:bg-muted"}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            className="mj-press rounded-full border border-border bg-panel-alt p-1.5 text-muted hover:text-text"
            aria-label="Next slide"
          >
            <ChevronRightIcon />
          </button>
        </div>
      )}
    </section>
  );
}
