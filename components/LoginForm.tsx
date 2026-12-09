"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { WELCOME_FLAG } from "@/lib/inspiration/daily";

const ERROR_TEXT: Record<string, string> = {
  invalid_credentials: "Wrong username or password.",
};

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(ERROR_TEXT[data?.error] ?? "Something went wrong.");
        setSubmitting(false);
        return;
      }
      // One welcome quote per sign-in (components/inspiration/WelcomeQuote.tsx).
      try {
        sessionStorage.setItem(WELCOME_FLAG, "1");
      } catch {
        // Storage blocked - the welcome is just skipped.
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Something went wrong.");
      setSubmitting(false);
    }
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
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter password"
          className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 text-text"
        />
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
