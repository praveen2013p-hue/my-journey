"use client";

import { useEffect, useState } from "react";
import { dismissToast, flushPendingDeletes, subscribeToasts, type ToastItem } from "@/lib/toast";

/** Renders toasts from lib/toast.ts above the phone dock, announced to screen readers. */
export function Toaster() {
  const [list, setList] = useState<ToastItem[]>([]);
  useEffect(() => subscribeToasts(setList), []);
  useEffect(() => {
    window.addEventListener("pagehide", flushPendingDeletes);
    return () => window.removeEventListener("pagehide", flushPendingDeletes);
  }, []);

  return (
    <div className="mj-toasts" role="status" aria-live="polite" aria-atomic="false">
      {list.map((t) => (
        <div key={t.id} className={`mj-toast mj-toast-${t.tone}`}>
          <span className="min-w-0 flex-1">{t.message}</span>
          {t.undo ? (
            <button type="button" onClick={t.undo} className="mj-toast-undo">
              Undo
            </button>
          ) : (
            <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="mj-toast-x">
              ×
            </button>
          )}
          {t.durationMs ? <i className="mj-toast-bar" style={{ animationDuration: `${t.durationMs}ms` }} aria-hidden="true" /> : null}
        </div>
      ))}
    </div>
  );
}
