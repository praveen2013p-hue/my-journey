"use client";

import { useState } from "react";

/**
 * Masked by default ("•••• ••••") - fetches the decrypted value from
 * app/api/vault/items/[id]/reveal/route.ts only when explicitly clicked,
 * and never caches it across unmounts.
 *
 * Since the Dec 2026 audit the server asks for a fresh check first (two-step
 * code, or password when two-step is off); one check unlocks every number
 * for 10 minutes. Each view is recorded, and the last one is shown here.
 */
const btn = "inline-flex min-h-[36px] items-center rounded-md border border-border-strong bg-panel-alt px-2.5 text-xs font-medium text-muted hover:text-text";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function RevealIdentifier({ itemId, hasIdentifier }: { itemId: string; hasIdentifier: boolean }) {
  const [value, setValue] = useState<string | null>(null);
  const [previous, setPrevious] = useState<{ by: string; at: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [asking, setAsking] = useState<null | "code" | "password">(null);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!hasIdentifier) return <span className="text-xs text-muted">No number on file</span>;

  async function reveal() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/vault/items/${itemId}/reveal`, { cache: "no-store" });
      if (res.status === 403) {
        const how = await fetch("/api/vault/unlock").then((r) => r.json()).catch(() => ({ method: "password" }));
        setAsking(how.method === "code" ? "code" : "password");
        return;
      }
      const body = await res.json();
      setValue(body.identifier ?? "—");
      setPrevious(body.previous ?? null);
    } catch {
      setError("Couldn't load. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/vault/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      });
      if (res.status === 429) {
        setError("Too many tries. Wait 15 minutes.");
        return;
      }
      if (!res.ok) {
        setError(asking === "code" ? "That code didn't work." : "That password didn't work.");
        return;
      }
      setAsking(null);
      setSecret("");
    } finally {
      setLoading(false);
    }
    await reveal();
  }

  if (value !== null) {
    return (
      <span className="inline-flex flex-col gap-1">
        <span className="inline-flex items-center gap-1.5 font-mono text-sm text-text">
          {value}
          <button type="button" onClick={() => setValue(null)} className={btn}>
            Hide
          </button>
        </span>
        {previous && (
          <span className="text-xs text-muted">
            Last shown {when(previous.at)} by {previous.by}
          </span>
        )}
      </span>
    );
  }

  if (asking) {
    return (
      <form onSubmit={unlock} className="flex flex-col gap-1.5">
        <label htmlFor={`unlock-${itemId}`} className="text-xs text-muted">
          {asking === "code" ? "Enter your two-step code to show numbers for 10 minutes" : "Enter your password to show numbers for 10 minutes"}
        </label>
        <span className="flex flex-wrap items-center gap-1.5">
          <input
            id={`unlock-${itemId}`}
            type={asking === "code" ? "text" : "password"}
            inputMode={asking === "code" ? "numeric" : undefined}
            autoComplete={asking === "code" ? "one-time-code" : "current-password"}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            autoFocus
            className="min-h-[36px] w-40 rounded-md border border-border-strong bg-field px-2 text-base text-text sm:text-sm"
          />
          <button type="submit" disabled={loading || !secret} className={btn}>
            {loading ? "…" : "Unlock"}
          </button>
          <button type="button" onClick={() => { setAsking(null); setSecret(""); setError(null); }} className={btn}>
            Cancel
          </button>
        </span>
        {error && (
          <span role="alert" className="text-xs text-neg">
            {error}
          </span>
        )}
      </form>
    );
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <span className="inline-flex items-center gap-1.5">
        <span className="font-mono text-sm tracking-widest text-muted">•••• ••••</span>
        <button type="button" disabled={loading} onClick={reveal} className={btn}>
          {loading ? "…" : "Show"}
        </button>
      </span>
      {error && (
        <span role="alert" className="text-xs text-neg">
          {error}
        </span>
      )}
    </span>
  );
}
