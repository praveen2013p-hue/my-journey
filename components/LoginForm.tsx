"use client";

import { useRouter } from "next/navigation";
import { startAuthentication, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useEffect, useRef, useState } from "react";
import { EyeIcon, EyeOffIcon } from "./icons";

const ERROR_TEXT: Record<string, string> = {
  invalid_credentials: "Wrong username or password.",
  too_many_attempts: "Too many wrong tries. Please wait a few minutes and try again.",
  wrong_code: "That code didn't work. Check the app and try the newest code.",
  expired: "That took too long. Please enter your password again.",
};

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Two-step login: after a correct password the server asks for the app code.
  const [twoStep, setTwoStep] = useState(false);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  // Fingerprint / face unlock: an extra way through step 2 (never replaces the code).
  const [hasPasskey, setHasPasskey] = useState(false);
  const autoTried = useRef(false);

  async function handlePasskey() {
    setSubmitting(true);
    setError(null);
    try {
      const o = await fetch("/api/auth/two-step/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "options" }),
      });
      const od = await o.json().catch(() => null);
      if (!o.ok) {
        if (od?.error === "expired") {
          setTwoStep(false);
          setPassword("");
        }
        setError(ERROR_TEXT[od?.error] ?? "Use your app code instead.");
        setSubmitting(false);
        return;
      }
      const response = await startAuthentication({ optionsJSON: od.options });
      const v = await fetch("/api/auth/two-step/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "verify", response }),
      });
      const vd = await v.json().catch(() => null);
      if (!v.ok) {
        setError(vd?.error === "too_many_attempts" ? ERROR_TEXT.too_many_attempts : "Fingerprint or face didn't match. Use your app code instead.");
        setSubmitting(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      // Cancelled or not available: quietly fall back to the code box.
      setError("Cancelled. You can try again or type your app code.");
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (twoStep && hasPasskey && !autoTried.current && browserSupportsWebAuthn()) {
      autoTried.current = true;
      void handlePasskey();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twoStep, hasPasskey]);

  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/two-step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (data?.error === "expired") {
          setTwoStep(false);
          setPassword("");
          setCode("");
        }
        setError(ERROR_TEXT[data?.error] ?? "Something went wrong.");
        setSubmitting(false);
        return;
      }
      router.push(data?.usedRecoveryCode ? `/settings?recoveryCodesLeft=${data.recoveryCodesLeft}#security` : "/dashboard");
      router.refresh();
    } catch {
      setError("Something went wrong.");
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(ERROR_TEXT[data?.error] ?? "Something went wrong.");
        setSubmitting(false);
        return;
      }
      if (data?.twoStep) {
        setHasPasskey(Boolean(data.passkey));
        setTwoStep(true);
        setSubmitting(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Something went wrong.");
      setSubmitting(false);
    }
  }

  if (twoStep) {
    return (
      <form onSubmit={handleCode} className="flex flex-col gap-2.5">
        {hasPasskey && browserSupportsWebAuthn() && (
          <button
            type="button"
            onClick={handlePasskey}
            disabled={submitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] border border-gold bg-gold font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
          >
            <span aria-hidden>🔓</span> Use fingerprint or face
          </button>
        )}
        <div>
          <label htmlFor="code" className="mb-1 block text-xs text-muted">
            {useRecovery ? "Recovery code" : "6-digit code from your authenticator app"}
          </label>
          <input
            id="code"
            type="text"
            inputMode={useRecovery ? "text" : "numeric"}
            autoComplete="one-time-code"
            autoFocus
            maxLength={useRecovery ? 14 : 6}
            value={code}
            onChange={(e) => setCode(useRecovery ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, ""))}
            placeholder={useRecovery ? "XXXX-XXXX-XX" : "123456"}
            className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 text-center font-mono text-lg tracking-[0.3em] text-text"
          />
        </div>
        <button
          type="submit"
          disabled={submitting || (useRecovery ? code.replace(/[^0-9A-Z]/gi, "").length !== 10 : code.length !== 6)}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[10px] border border-gold bg-gold font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Checking…" : "Verify"}
        </button>
        <button
          type="button"
          onClick={() => {
            setUseRecovery((v) => !v);
            setCode("");
            setError(null);
          }}
          className="text-xs text-muted underline-offset-2 hover:text-gold-light hover:underline"
        >
          {useRecovery ? "Use the app code instead" : "Lost your phone? Use a recovery code"}
        </button>
        {error && <p className="rounded-lg border border-neg-border bg-neg-wash px-3 py-2 text-sm text-neg">{error}</p>}
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
      <div>
        <label htmlFor="username" className="mb-1 block text-xs text-muted">
          Username
        </label>
        <input
          id="username"
          type="text"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="your.username"
          className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1 block text-xs text-muted">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field pl-3 pr-12 text-text"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            aria-controls="password"
            className="absolute right-0 top-0 flex h-[44px] w-[44px] items-center justify-center rounded-r-lg text-muted hover:text-text"
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting || !username || !password}
        className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[10px] border border-gold bg-gold font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
      >
        {submitting ? "Signing in…" : "Sign in"}
      </button>

      {error && <p className="rounded-lg border border-neg-border bg-neg-wash px-3 py-2 text-sm text-neg">{error}</p>}
    </form>
  );
}
