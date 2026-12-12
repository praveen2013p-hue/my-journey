"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/**
 * Friendly stand-in for a page that failed to load (audit, Dec 2026): the
 * site used to show the framework's bare error text with no way back. Uses
 * the same tokens as every card, so it follows the active look.
 */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";

  useEffect(() => {
    console.error(error);
    // Screen readers land on the message, not on whatever had focus.
    headingRef.current?.focus();
  }, [error]);

  return (
    <div role="alert" className="mj-fade-in mx-auto flex w-full max-w-lg flex-col items-center gap-3 rounded-2xl border border-border bg-panel px-6 py-12 text-center">
      <span className="text-3xl text-gold-light" aria-hidden="true">
        ✦
      </span>
      <h1 ref={headingRef} tabIndex={-1} className="font-serif text-2xl font-semibold text-text outline-none">
        This page didn&apos;t load
      </h1>
      <p className="max-w-sm text-sm text-muted">
        Something went wrong while fetching your data. Nothing was changed or lost. Usually trying again fixes it.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-gold bg-gold px-5 text-sm font-semibold text-bg hover:bg-gold-hover"
        >
          Try again
        </button>
        <Link
          href="/dashboard"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-panel-alt px-5 text-sm font-medium !text-text hover:bg-panel"
        >
          Go to Dashboard
        </Link>
      </div>
      {digest ? <p className="mt-2 text-xs text-muted">Error code: {digest}</p> : null}
    </div>
  );
}
