"use client";

import { useEffect } from "react";

/** Only in production - registering in `next dev` fights Fast Refresh's own asset invalidation for no benefit. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Best-effort - a failed registration just means no offline fallback page, nothing breaks.
    });
  }, []);

  return null;
}
