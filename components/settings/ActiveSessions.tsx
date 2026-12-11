"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export interface SessionView {
  id: string;
  device: string;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
  usedTwoStep: boolean;
}

const btnPlain =
  "min-h-[36px] rounded-lg border border-border-strong bg-panel-alt px-3 text-sm font-medium hover:bg-panel disabled:opacity-60";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export function ActiveSessions({ sessions, available }: { sessions: SessionView[]; available: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!available) {
    return (
      <p className="text-sm text-muted">
        Not switched on yet - the login security tables haven&apos;t been added to the database.
      </p>
    );
  }

  async function revoke(id: string) {
    setBusy(id);
    const res = await fetch("/api/security/sessions/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const data = await res.json().catch(() => null);
    setBusy(null);
    if (data?.signedOutSelf) {
      router.push("/login");
      return;
    }
    router.refresh();
  }

  async function revokeOthers() {
    setBusy("others");
    const res = await fetch("/api/security/sessions/revoke-others", { method: "POST" });
    const data = await res.json().catch(() => null);
    setBusy(null);
    setNote(res.ok ? `Signed out ${data?.count ?? 0} other device${data?.count === 1 ? "" : "s"}.` : "Something went wrong.");
    router.refresh();
  }

  const others = sessions.filter((s) => !s.current).length;

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted">
        Every place you&apos;re signed in right now. Don&apos;t recognise one? Sign it out - it stops working at once.
      </p>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="font-medium">
                {s.device}
                {s.current && (
                  <span className="ml-2 rounded-full border border-pos-border bg-pos-wash px-2 py-0.5 text-[11px] font-semibold text-pos">
                    This device
                  </span>
                )}
                {s.usedTwoStep && (
                  <span className="ml-2 rounded-full border border-gold-border bg-gold-wash px-2 py-0.5 text-[11px] text-gold-light">
                    2-step
                  </span>
                )}
              </div>
              <div className="text-xs text-muted">
                Signed in {when(s.createdAt)} · last active {when(s.lastSeenAt)}
                {s.ip ? ` · ${s.ip}` : ""}
              </div>
            </div>
            <button type="button" onClick={() => revoke(s.id)} disabled={busy !== null} className={btnPlain}>
              {busy === s.id ? "Signing out…" : "Sign out"}
            </button>
          </li>
        ))}
        {sessions.length === 0 && <li className="px-3.5 py-2.5 text-muted">No tracked sessions yet.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={revokeOthers} disabled={busy !== null || others === 0} className={btnPlain}>
          {busy === "others" ? "Signing out…" : "Sign out all other devices"}
        </button>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>
      <p className="text-xs text-muted">
        Emergency: changing MOCK_AUTH_SECRET in Vercel signs out every device at once, including this one.
      </p>
    </div>
  );
}
