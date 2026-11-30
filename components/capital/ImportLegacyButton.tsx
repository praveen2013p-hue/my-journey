"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** One-click, one-time import of the old monthly US Trading Capital entries as deposit/withdrawal cash_flows (direct ask). Only rendered by the page when there's legacy data and no cash_flows yet. */
export function ImportLegacyButton() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleImport() {
    if (!confirm("Import your old US Trading Capital monthly entries as deposits/withdrawals here? This only adds new entries - nothing existing is changed or deleted.")) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/us-market-business/import-as-cash-flows", { method: "POST" });
      if (!res.ok) throw new Error("Couldn't import.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={handleImport}
        disabled={submitting}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 font-medium text-text hover:bg-panel disabled:opacity-60"
      >
        {submitting ? "Importing…" : "Import old monthly entries"}
      </button>
      {error && <span className="text-sm text-neg">{error}</span>}
    </div>
  );
}
