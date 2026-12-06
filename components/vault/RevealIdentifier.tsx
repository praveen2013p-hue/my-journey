"use client";

import { useState } from "react";

/**
 * Masked by default ("•••• stored") - fetches the decrypted value from
 * app/api/vault/items/[id]/reveal/route.ts only when explicitly clicked,
 * and never caches it across unmounts.
 */
export function RevealIdentifier({ itemId, hasIdentifier }: { itemId: string; hasIdentifier: boolean }) {
  const [value, setValue] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!hasIdentifier) return <span className="text-xs text-muted">No number on file</span>;

  if (value !== null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-sm text-text">
        {value}
        <button
          type="button"
          onClick={() => setValue(null)}
          className="rounded-md border border-border-strong bg-panel-alt px-1.5 py-0.5 text-xs font-medium text-muted hover:text-text"
        >
          Hide
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-sm tracking-widest text-muted">•••• ••••</span>
      <button
        type="button"
        disabled={loading}
        onClick={async () => {
          setLoading(true);
          try {
            const res = await fetch(`/api/vault/items/${itemId}/reveal`);
            const body = await res.json();
            setValue(body.identifier ?? "—");
          } finally {
            setLoading(false);
          }
        }}
        className="rounded-md border border-border-strong bg-panel-alt px-1.5 py-0.5 text-xs font-medium text-muted hover:text-text"
      >
        {loading ? "…" : "Show"}
      </button>
    </span>
  );
}
