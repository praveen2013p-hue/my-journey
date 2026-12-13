"use client";

import { useState } from "react";
import type { Market } from "@/lib/db/schema-types";
import { toast } from "@/lib/toast";

/** Downloads every open position and completed trade as an Excel file (Summary, Open positions, Completed trades). */
export function ExportTradesButton({ market }: { market: Market }) {
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const res = await fetch(`/api/export/market-trades?market=${market}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const name =
        /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `${market.toLowerCase()}-market-trades.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      toast("Couldn't make the Excel file. Try again in a moment.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 font-semibold text-text hover:bg-panel disabled:opacity-60"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" className="text-pos" stroke="currentColor" />
        <path d="M8 8l8 8M16 8l-8 8" className="text-pos" stroke="currentColor" />
      </svg>
      {busy ? "Preparing…" : "Export to Excel"}
    </button>
  );
}
