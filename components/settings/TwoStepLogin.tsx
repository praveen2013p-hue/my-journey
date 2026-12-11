"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  enabled: boolean;
  recoveryCodesLeft: number;
  emergencyOff: boolean;
  available: boolean;
}

type Mode =
  | { kind: "idle" }
  | { kind: "setup"; qrSvg: string; secret: string }
  | { kind: "codes"; codes: string[] }
  | { kind: "askCode"; action: "disable" | "regenerate" };

const ERRORS: Record<string, string> = {
  wrong_code: "That code didn't work. Use the newest code from the app.",
  too_many_attempts: "Too many wrong tries. Wait 15 minutes and try again.",
  already_enabled: "Two-step login is already on.",
  no_setup: "Set-up expired. Start again.",
};

const btnGold =
  "min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60";
const btnPlain =
  "min-h-[40px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-sm font-medium hover:bg-panel disabled:opacity-60";

async function post(url: string, body?: unknown, method = "POST") {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, data };
}

export function TwoStepLogin({ enabled, recoveryCodesLeft, emergencyOff, available }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function fail(data: { error?: string } | null) {
    setError(ERRORS[data?.error ?? ""] ?? "Something went wrong.");
    setBusy(false);
  }

  async function startSetup() {
    setBusy(true);
    setError(null);
    const { ok, data } = await post("/api/security/two-step/setup");
    if (!ok) return fail(data);
    setMode({ kind: "setup", qrSvg: data.qrSvg, secret: data.secret });
    setCode("");
    setBusy(false);
  }

  async function confirmSetup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { ok, data } = await post("/api/security/two-step/confirm", { code });
    if (!ok) return fail(data);
    setMode({ kind: "codes", codes: data.recoveryCodes });
    setSaved(false);
    setBusy(false);
  }

  async function cancelSetup() {
    await post("/api/security/two-step/setup", undefined, "DELETE");
    setMode({ kind: "idle" });
    setError(null);
  }

  async function submitCode(e: React.FormEvent, action: "disable" | "regenerate") {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const url = action === "disable" ? "/api/security/two-step/disable" : "/api/security/two-step/recovery-codes";
    const { ok, data } = await post(url, { code });
    if (!ok) return fail(data);
    setBusy(false);
    setCode("");
    if (action === "regenerate") {
      setMode({ kind: "codes", codes: data.recoveryCodes });
      setSaved(false);
    } else {
      setMode({ kind: "idle" });
      router.refresh();
    }
  }

  function downloadCodes(codes: string[]) {
    const text = [
      "My Journey - two-step login recovery codes",
      `Created ${new Date().toLocaleString()}`,
      "Each code works once. Keep this somewhere safe, away from your phone.",
      "",
      ...codes,
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-journey-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
    setSaved(true);
  }

  if (!available) {
    return (
      <p className="text-sm text-muted">
        Not switched on yet - the login security tables haven&apos;t been added to the database.
      </p>
    );
  }

  const errorBox = error && (
    <p className="mt-3 rounded-lg border border-neg-border bg-neg-wash px-3 py-2 text-sm text-neg">{error}</p>
  );

  if (mode.kind === "setup") {
    return (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          className="h-44 w-44 shrink-0 overflow-hidden rounded-lg bg-white p-1.5 [&>svg]:h-full [&>svg]:w-full"
          aria-label="QR code for your authenticator app"
          // Generated server-side by the qrcode library from our own otpauth link.
          dangerouslySetInnerHTML={{ __html: mode.qrSvg }}
        />
        <form onSubmit={confirmSetup} className="flex min-w-0 flex-1 flex-col gap-2.5 text-sm">
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>Open Google Authenticator, Microsoft Authenticator or 1Password on your phone.</li>
            <li>Add an account and scan this QR code.</li>
            <li>Type the 6-digit code the app shows.</li>
          </ol>
          <details className="text-xs text-muted">
            <summary className="cursor-pointer">Can&apos;t scan? Enter this key instead</summary>
            <code className="mt-1 block break-all rounded bg-panel-alt px-2 py-1 font-mono text-text">
              {mode.secret.match(/.{1,4}/g)?.join(" ")}
            </code>
          </details>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="123456"
            aria-label="6-digit code"
            className="min-h-[44px] w-40 rounded-lg border border-border-strong bg-field px-3 text-center font-mono text-lg tracking-[0.3em] text-text"
          />
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" disabled={busy || code.length !== 6} className={btnGold}>
              {busy ? "Checking…" : "Turn on two-step login"}
            </button>
            <button type="button" onClick={cancelSetup} className={btnPlain}>
              Cancel
            </button>
          </div>
          {errorBox}
        </form>
      </div>
    );
  }

  if (mode.kind === "codes") {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <div className="rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 font-medium text-pos">
          Two-step login is on. Save these recovery codes now - this is the only time they are shown.
        </div>
        <p className="text-muted">
          If you lose your phone, type one of these instead of the 6-digit code. Each works once.
        </p>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-border bg-panel-alt px-4 py-3 font-mono sm:grid-cols-5">
          {mode.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => downloadCodes(mode.codes)} className={btnPlain}>
            Download as text file
          </button>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(mode.codes.join("\n")).then(() => setSaved(true))}
            className={btnPlain}
          >
            Copy
          </button>
          <button
            type="button"
            disabled={!saved}
            onClick={() => {
              setMode({ kind: "idle" });
              router.refresh();
            }}
            className={btnGold}
            title={saved ? undefined : "Download or copy the codes first"}
          >
            I&apos;ve saved them
          </button>
        </div>
      </div>
    );
  }

  if (mode.kind === "askCode") {
    const isDisable = mode.action === "disable";
    return (
      <form onSubmit={(e) => submitCode(e, mode.action)} className="flex flex-col gap-2.5 text-sm">
        <p className="text-muted">
          {isDisable
            ? "Enter a code from your authenticator app (or a recovery code) to turn two-step login off."
            : "Enter a code from your authenticator app. Your old recovery codes will stop working."}
        </p>
        <input
          autoComplete="one-time-code"
          maxLength={14}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="123456"
          aria-label="Code"
          className="min-h-[44px] w-44 rounded-lg border border-border-strong bg-field px-3 text-center font-mono text-lg tracking-[0.2em] text-text"
        />
        <div className="flex flex-wrap gap-2.5">
          <button
            type="submit"
            disabled={busy || code.length < 6}
            className={isDisable ? "min-h-[40px] rounded-lg border border-neg-border bg-neg-wash px-3.5 text-sm font-semibold text-neg disabled:opacity-60" : btnGold}
          >
            {busy ? "Checking…" : isDisable ? "Turn off" : "Make new codes"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode({ kind: "idle" });
              setError(null);
              setCode("");
            }}
            className={btnPlain}
          >
            Cancel
          </button>
        </div>
        {errorBox}
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      {emergencyOff && (
        <div className="rounded-[10px] border border-warn-border bg-warn-wash px-4 py-2.5 font-medium text-warn">
          Emergency switch is on (TWO_STEP_EMERGENCY_OFF) - sign-in only asks for the password. Remove it in Vercel
          once you&apos;re back in.
        </div>
      )}
      {enabled ? (
        <>
          <p>
            <span className="font-semibold text-pos">On.</span>{" "}
            <span className="text-muted">
              Sign-in asks for a 6-digit code from your authenticator app after the password.
            </span>
          </p>
          <p className={recoveryCodesLeft <= 3 ? "font-medium text-warn" : "text-muted"}>
            {recoveryCodesLeft} of 10 recovery codes left.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setMode({ kind: "askCode", action: "regenerate" })} className={btnPlain}>
              New recovery codes
            </button>
            <button type="button" onClick={() => setMode({ kind: "askCode", action: "disable" })} className={btnPlain}>
              Turn off
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">
            <span className="font-semibold text-warn">Off.</span> Add a 6-digit code from an authenticator app to every
            sign-in, so a stolen password alone can&apos;t open your money pages.
          </p>
          <div>
            <button type="button" onClick={startSetup} disabled={busy} className={btnGold}>
              {busy ? "Preparing…" : "Set up two-step login"}
            </button>
          </div>
        </>
      )}
      {errorBox}
    </div>
  );
}
