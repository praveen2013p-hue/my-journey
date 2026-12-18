"use client";

import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface PasskeyInfo {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

const btnGold =
  "min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60";
const btnPlain =
  "min-h-[40px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-sm font-medium hover:bg-panel disabled:opacity-60";

const post = (body: unknown) =>
  fetch("/api/security/passkeys/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Fingerprint / face unlock for this phone or computer - an extra on top of two-step, never instead of it. */
export function PasskeyUnlock({ twoStepOn, keys }: { twoStepOn: boolean; keys: PasskeyInfo[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!twoStepOn) {
    return <p className="text-sm text-muted">Turn on two-step login above first. Fingerprint or face unlock is an extra on top of it.</p>;
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const o = await post({ step: "options", code });
      const od = await o.json().catch(() => null);
      if (!o.ok) {
        setError(od?.error === "wrong_code" ? "That app code didn't work." : od?.error === "too_many_attempts" ? "Too many wrong tries. Wait a while." : "Something went wrong.");
        setBusy(false);
        return;
      }
      const response = await startRegistration({ optionsJSON: od.options });
      const v = await post({ step: "verify", response, label });
      if (!v.ok) {
        const vd = await v.json().catch(() => null);
        setError(vd?.error === "expired" ? "That took too long. Try again." : "Couldn't save it. Try again.");
        setBusy(false);
        return;
      }
      setAdding(false);
      setCode("");
      setLabel("");
      setBusy(false);
      router.refresh();
    } catch {
      setError("Cancelled, or this device can't do fingerprint/face unlock.");
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    await fetch("/api/security/passkeys", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setBusy(false);
    router.refresh();
  }

  const supported = typeof window === "undefined" ? true : browserSupportsWebAuthn();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted">
        Skip typing the 6-digit code: after your password, unlock with this device&apos;s fingerprint or face. Your
        password and app code still work, so you can never be locked out.
      </p>
      {keys.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{k.label}</span>
                <span className="block text-xs text-muted">
                  Added {new Date(k.createdAt).toLocaleDateString()} · {k.lastUsedAt ? `used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "not used yet"}
                </span>
              </span>
              <button type="button" disabled={busy} onClick={() => remove(k.id)} className={btnPlain}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form onSubmit={add} className="flex flex-col gap-2.5">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={40}
            placeholder="Name, e.g. My phone"
            aria-label="Name for this device"
            className="min-h-[44px] rounded-lg border border-border-strong bg-field px-3 text-text"
          />
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="App code 123456"
            aria-label="6-digit app code to confirm it's you"
            className="min-h-[44px] w-48 rounded-lg border border-border-strong bg-field px-3 text-center font-mono text-lg tracking-[0.2em] text-text"
          />
          <div className="flex gap-2.5">
            <button type="submit" disabled={busy || code.length !== 6} className={btnGold}>
              {busy ? "Waiting for your phone…" : "Add fingerprint / face"}
            </button>
            <button type="button" onClick={() => setAdding(false)} className={btnPlain}>
              Cancel
            </button>
          </div>
        </form>
      ) : supported ? (
        <div>
          <button type="button" onClick={() => setAdding(true)} className={btnGold}>
            {keys.length ? "Add another device" : "Set up fingerprint / face unlock"}
          </button>
        </div>
      ) : (
        <p className="text-muted">This browser can&apos;t do fingerprint or face unlock.</p>
      )}
      {error && <p className="rounded-lg border border-neg-border bg-neg-wash px-3 py-2 text-sm text-neg">{error}</p>}
    </div>
  );
}
