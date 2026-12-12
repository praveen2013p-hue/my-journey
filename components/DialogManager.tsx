"use client";

import { useEffect } from "react";

/*
 * One place that gives every pop-up native dialog manners (audit, Dec 2026).
 * The site has ~16 hand-built modals; only some closed on Esc and none kept
 * keyboard focus inside. Rather than touch each one, this watches for any
 * open [role="dialog"][aria-modal="true"] and:
 *   - moves focus into it when it opens (unless something inside already has it),
 *   - keeps Tab / Shift+Tab cycling inside it,
 *   - closes it on Esc by pressing its own Close button (aria-label "Close..."
 *     or data-dialog-close), only if the modal's own code didn't already,
 *   - puts focus back where it was when the dialog goes away.
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function isShown(el: Element): boolean {
  return el.isConnected && el.getClientRects().length > 0 && !el.closest("[inert], [aria-hidden='true']");
}

function openDialogs(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')).filter(isShown);
}

function topDialog(): HTMLElement | null {
  const all = openDialogs();
  return all.length ? all[all.length - 1] : null;
}

function focusables(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isShown);
}

function closeButton(dialog: HTMLElement): HTMLElement | null {
  return dialog.querySelector<HTMLElement>('[data-dialog-close], button[aria-label^="Close"]');
}

export function DialogManager() {
  useEffect(() => {
    const returnTo = new Map<HTMLElement, HTMLElement | null>();
    let lastFocus: HTMLElement | null = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    function onFocusIn(e: FocusEvent) {
      if (e.target instanceof HTMLElement && !e.target.closest('[role="dialog"]')) lastFocus = e.target;
    }

    function sync() {
      const shown = new Set(openDialogs());
      for (const dialog of shown) {
        if (returnTo.has(dialog)) continue;
        returnTo.set(dialog, lastFocus);
        if (!dialog.contains(document.activeElement)) {
          requestAnimationFrame(() => {
            if (dialog.contains(document.activeElement)) return;
            const auto = dialog.querySelector<HTMLElement>("[autofocus], [data-autofocus]");
            const items = focusables(dialog);
            // On touch screens don't jump into a field: that would pop the
            // keyboard over the form. Focus the dialog itself instead.
            const fine = window.matchMedia("(pointer: fine)").matches;
            const field = items.find((n) => n.matches("input, select, textarea"));
            const target = auto ?? (fine ? (field ?? items.find((n) => n !== closeButton(dialog)) ?? items[0]) : null);
            if (target) target.focus({ preventScroll: true });
            else {
              if (!dialog.hasAttribute("tabindex")) dialog.setAttribute("tabindex", "-1");
              dialog.focus({ preventScroll: true });
            }
          });
        }
      }
      for (const [dialog, prev] of returnTo) {
        if (shown.has(dialog)) continue;
        returnTo.delete(dialog);
        // Only hand focus back if it was lost with the dialog.
        const active = document.activeElement;
        if (prev && prev.isConnected && (!active || active === document.body)) prev.focus({ preventScroll: true });
      }
    }

    function onKey(e: KeyboardEvent) {
      const dialog = topDialog();
      if (!dialog) return;
      if (e.key === "Escape") {
        // Let the modal's own handler run first; step in only if it's still open.
        setTimeout(() => {
          if (isShown(dialog)) closeButton(dialog)?.click();
        }, 0);
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables(dialog);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }

    let queued = 0;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        sync();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal", "class", "hidden", "inert"] });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKey);
    sync();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(queued);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return null;
}
