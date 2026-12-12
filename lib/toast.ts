/*
 * Tiny toast store (audit, Dec 2026). Replaces the browser's grey confirm()
 * box on deletes with "Deleting... Undo", and gives saves a spoken status
 * (the Toaster renders inside an aria-live region).
 */

export interface ToastItem {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
  /** Present while an undoable action is waiting. */
  undo?: () => void;
  /** Length of the undo window in ms; drives the countdown bar. */
  durationMs?: number;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const pending = new Map<number, () => void>();

function emit() {
  for (const l of listeners) l(items);
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener(items);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

/** Show a short status message ("Saved"). */
export function toast(message: string, tone: ToastItem["tone"] = "success", ms = 3500): number {
  const id = nextId++;
  items = [...items.slice(-2), { id, message, tone }];
  emit();
  setTimeout(() => dismissToast(id), ms);
  return id;
}

export const UNDO_MS = 5000;

/**
 * Drop-in for `if (!confirm(...)) return;` before a delete:
 *   if (!(await undoableDelete("Entry deleted"))) return;
 * Resolves true once the undo window passes (the caller then deletes), or
 * false if the person pressed Undo. Leaving the page during the window
 * counts as "go ahead", the same as the old confirm.
 */
export function undoableDelete(message: string, ms = UNDO_MS): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(true);
  // Same delete pressed twice while waiting: ignore the second press.
  if (items.some((t) => t.undo && t.message === message)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const id = nextId++;
    let settled = false;
    const finish = (go: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pending.delete(id);
      dismissToast(id);
      if (!go) toast("Kept. Nothing was deleted.", "info", 2500);
      resolve(go);
    };
    const timer = setTimeout(() => finish(true), ms);
    pending.set(id, () => finish(true));
    items = [...items.slice(-2), { id, message, tone: "info", undo: () => finish(false), durationMs: ms }];
    emit();
  });
}

/** Run every waiting delete now (page is being closed or hidden for good). */
export function flushPendingDeletes() {
  for (const run of Array.from(pending.values())) run();
}
