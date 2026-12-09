"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { countUpValueAt, formatCountUp, type CountUpFormat } from "@/lib/count-up";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/**
 * A number that counts up to its value the first time it scrolls into view.
 * Server render (and reduced-motion users) get the final value straight
 * away; the animation only ever changes what's on screen, never the value.
 */
export function CountUp({
  value,
  format = "int",
  duration = 1100,
  className,
}: {
  value: number;
  format?: CountUpFormat;
  duration?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const from = useRef(0);

  // Park the number at its start value before the browser paints, so a
  // client-side navigation never flashes the final figure first.
  useLayoutEffect(() => {
    if (!reduced) setShown(from.current);
  }, [value, reduced]);

  useEffect(() => {
    const el = ref.current;
    if (reduced || !el) return;

    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const v = countUpValueAt(from.current, value, now - start, duration);
      setShown(v);
      if (v !== value) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          frame = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, duration, reduced]);

  const display = shown === null || reduced ? value : shown;
  return (
    <span ref={ref} className={className}>
      <span aria-hidden="true">{formatCountUp(display, format)}</span>
      <span className="sr-only">{formatCountUp(value, format)}</span>
    </span>
  );
}
