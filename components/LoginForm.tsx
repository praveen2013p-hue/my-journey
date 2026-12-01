"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ERROR_TEXT: Record<string, string> = {
  invalid_code: "Wrong access code.",
  not_allowed: "That Google account isn't on the approved list for this workspace.",
};

export function LoginForm({ allowedEmails }: { allowedEmails: string[] }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [submittingEmail, setSubmittingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(email: string) {
    setSubmittingEmail(email);
    setError(null);
    try {
      const res = await fetch("/api/auth/mock-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(ERROR_TEXT[data?.error] ?? "Something went wrong.");
        setSubmittingEmail(null);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Something went wrong.");
      setSubmittingEmail(null);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <label htmlFor="access-code" className="mb-1 block text-xs text-muted">
          Access code
        </label>
        <input
          id="access-code"
          type="password"
          autoComplete="off"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter access code"
          className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
        />
      </div>

      {allowedEmails.map((email) => (
        <button
          key={email}
          type="button"
          disabled={submittingEmail !== null}
          onClick={() => handleLogin(email)}
          className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[10px] border border-gold bg-gold font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submittingEmail === email ? "Signing in…" : `Continue as ${email}`}
        </button>
      ))}

      {error && (
        <p className="rounded-lg border border-neg-border bg-neg-wash px-3 py-2 text-sm text-neg">{error}</p>
      )}
    </div>
  );
}
