"use client";

import { useState } from "react";

const MIN = 12;

const ERRORS: Record<string, string> = {
  wrong_password: "Current password is wrong.",
  wrong_code: "That two-step code didn't work. Use the newest code from the app.",
  too_short: `New password must be at least ${MIN} characters.`,
  same_password: "New password must be different from the current one.",
  too_many_attempts: "Too many wrong tries. Wait 15 minutes and try again.",
  not_available: "Not switched on yet - the login security tables haven't been added to the database.",
};

const field =
  "min-h-[44px] w-full max-w-sm rounded-lg border border-border-strong bg-field px-3 text-text";

/** How strong a new password looks, roughly - only a nudge, the server only enforces the length. */
function strength(pw: string): { label: string; tone: "neg" | "warn" | "pos" } {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (pw.length < MIN) return { label: `Too short (${pw.length}/${MIN})`, tone: "neg" };
  if (pw.length >= 16 || (pw.length >= 12 && kinds >= 3)) return { label: "Strong", tone: "pos" };
  return { label: "OK - longer is stronger", tone: "warn" };
}

export function ChangePassword({
  twoStepOn,
  changedAt,
  available,
}: {
  twoStepOn: boolean;
  changedAt: string | null;
  available: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (!available) {
    return (
      <p className="text-sm text-muted">
        Not switched on yet - the login security tables haven&apos;t been added to the database.
      </p>
    );
  }

  const s = strength(next);
  const mismatch = confirm.length > 0 && confirm !== next;
  const canSubmit =
    current.length > 0 && next.length >= MIN && confirm === next && (!twoStepOn || code.length >= 6) && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/security/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: current, newPassword: next, code }),
    });
    const data = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(ERRORS[data?.error] ?? "Something went wrong.");
      return;
    }
    setOpen(false);
    setCurrent("");
    setNext("");
    setConfirm("");
    setCode("");
    setDone(
      `Password changed.${data?.signedOut ? ` ${data.signedOut} other device${data.signedOut === 1 ? " was" : "s were"} signed out.` : ""} Use the new password next time you sign in.`,
    );
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        {done && (
          <div className="rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 font-medium text-pos">{done}</div>
        )}
        <p className="text-muted">
          {changedAt
            ? `Last changed ${new Date(changedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}.`
            : "Still the password set up in Vercel (LOGIN_USERS)."}{" "}
          Changing it signs out your other devices.
        </p>
        <div>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setDone(null);
            }}
            className="min-h-[40px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-sm font-medium hover:bg-panel"
          >
            Change password
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Current password</span>
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">New password (at least {MIN} characters)</span>
        <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={field} />
        {next && (
          <span className={`text-xs font-medium ${s.tone === "pos" ? "text-pos" : s.tone === "warn" ? "text-warn" : "text-neg"}`}>
            {s.label}
          </span>
        )}
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Type the new password again</span>
        <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={field} />
        {mismatch && <span className="text-xs font-medium text-neg">Doesn&apos;t match.</span>}
      </label>
      {twoStepOn && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Two-step code from your app</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={14}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="123456"
            className="min-h-[44px] w-44 rounded-lg border border-border-strong bg-field px-3 text-center font-mono tracking-[0.2em] text-text"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="submit"
          disabled={!canSubmit}
          className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save new password"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="min-h-[40px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-sm font-medium hover:bg-panel"
        >
          Cancel
        </button>
      </div>
      {error && <p className="rounded-lg border border-neg-border bg-neg-wash px-3 py-2 text-neg">{error}</p>}
    </form>
  );
}
