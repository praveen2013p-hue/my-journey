"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A form dialog that works on phones (Dec 2026 fix for the "Add trade" form
 * freezing on mobile).
 *
 * - Rendered into <body> through a portal, so no parent's overflow, animation
 *   or stacking order can clip or trap it (the page header used to hold it).
 * - The dim backdrop is itself the scroll area: a form taller than the screen
 *   scrolls instead of being cut off top and bottom.
 * - While the on-screen keyboard is open it shrinks to the part of the screen
 *   you can still see (visualViewport), so every field and the Save button can
 *   be scrolled to above the keyboard, and the focused field is kept in view.
 * - The page behind stops scrolling while it is open; Escape closes it.
 * - Phones get a bottom sheet, wider screens the usual centred card.
 */
export function FormSheet({
  title,
  label,
  onClose,
  widthClass = "sm:max-w-lg",
  panelClassName = "",
  headerClassName = "bg-panel",
  header,
  children,
}: {
  title: ReactNode;
  /** Accessible name for the dialog. */
  label: string;
  onClose: () => void;
  /** Max width on tablet and desktop, e.g. "sm:max-w-md". */
  widthClass?: string;
  /** Extra classes on the sheet card (e.g. the order window's buy/sell tint). */
  panelClassName?: string;
  /** Background/colour of the sticky title bar; defaults to the panel colour. */
  headerClassName?: string;
  /** Replaces the plain <h2> title with custom content (title is still the dialog's heading text when no header is given). */
  header?: ReactNode;
  children: ReactNode;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    // Stop the page behind from scrolling (and from stealing the swipe).
    const html = document.documentElement;
    const prev = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    // Fit the sheet to the visible area above the keyboard.
    const vv = window.visualViewport;
    function fit() {
      if (!vv || !overlay) return;
      overlay.style.setProperty("--mj-sheet-h", `${vv.height}px`);
      overlay.style.setProperty("--mj-sheet-top", `${vv.offsetTop}px`);
      const active = document.activeElement;
      if (active instanceof HTMLElement && overlay.contains(active) && active.matches("input, select, textarea")) {
        active.scrollIntoView({ block: "nearest" });
      }
    }
    fit();
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);

    // Focusing a field: wait for the keyboard to finish opening, then make
    // sure the field sits in the visible part of the sheet.
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    function onFocusIn(e: FocusEvent) {
      const t = e.target;
      if (!(t instanceof HTMLElement) || !t.matches("input, select, textarea")) return;
      clearTimeout(focusTimer);
      focusTimer = setTimeout(() => t.scrollIntoView({ block: "nearest" }), 300);
    }
    overlay.addEventListener("focusin", onFocusIn);

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);

    return () => {
      html.style.overflow = prev.html;
      document.body.style.overflow = prev.body;
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      overlay.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKey);
      clearTimeout(focusTimer);
    };
  }, []);

  // Only ever rendered after a tap (client state), never on the server.
  return createPortal(
    <div
      ref={overlayRef}
      className="mj-sheet fixed inset-x-0 z-50 overflow-y-auto overscroll-contain bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-no-pull
    >
      <div className="flex min-h-full items-end justify-center sm:items-center sm:p-4">
        <div
          className={`mj-sheet-panel w-full rounded-t-2xl border border-border bg-panel px-5 pt-1 sm:rounded-xl sm:px-6 sm:pt-2 ${widthClass} ${panelClassName}`}
        >
          <div className={`mj-sheet-head sticky top-0 z-10 -mx-5 mb-3 flex items-center justify-between gap-3 rounded-t-2xl px-5 pb-2 pt-3 sm:-mx-6 sm:px-6 sm:pt-4 ${headerClassName}`}>
            {header ?? <h2 className="text-lg font-semibold">{title}</h2>}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-panel-alt hover:text-text"
            >
              ✕
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
