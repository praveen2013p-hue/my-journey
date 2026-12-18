"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PUSH_PREFS, PUSH_TYPES, PUSH_TYPE_INFO, type PushPrefs, type PushType } from "@/lib/push/prefs";
import { toast } from "@/lib/toast";

type Phase = "loading" | "unsupported" | "not_set_up" | "off" | "on" | "blocked";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Settings > Trading data: switch phone notifications on for this device, and pick which kinds. */
export function PushNotifications() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [prefs, setPrefs] = useState<PushPrefs>(DEFAULT_PUSH_PREFS);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setPhase("unsupported");
      return;
    }
    const sub = await currentSubscription();
    const res = await fetch(`/api/push/subscribe${sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : ""}`).catch(() => null);
    if (!res?.ok) {
      setPhase("not_set_up");
      return;
    }
    const data = (await res.json()) as { configured: boolean; publicKey: string | null; subscribed: boolean; prefs: PushPrefs | null };
    setPublicKey(data.publicKey);
    if (!data.configured) setPhase("not_set_up");
    else if (data.subscribed && sub) {
      setPrefs(data.prefs ?? DEFAULT_PUSH_PREFS);
      setPhase("on");
    } else setPhase(Notification.permission === "denied" ? "blocked" : "off");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  async function turnOn() {
    if (!publicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPhase(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error("save failed");
      toast("Notifications are on for this device");
      await refresh();
    } catch {
      toast("Couldn't turn notifications on");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const sub = await currentSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      toast("Notifications are off for this device");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggle(type: PushType, value: boolean) {
    const next = { ...prefs, [type]: value };
    setPrefs(next);
    const sub = await currentSubscription();
    if (!sub) return;
    await fetch("/api/push/prefs", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint, prefs: next }),
    });
  }

  async function sendTest() {
    setBusy(true);
    const res = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
    const data = res?.ok ? ((await res.json()) as { sent: number }) : null;
    toast(data && data.sent > 0 ? "Test sent - check your phone" : "Nothing was delivered");
    setBusy(false);
  }

  const btn = "min-h-[44px] rounded-lg border border-border-strong px-4 text-sm font-medium text-text disabled:opacity-50";

  if (phase === "loading") return <p className="text-sm text-muted">Checking…</p>;
  if (phase === "unsupported")
    return (
      <p className="text-sm text-muted">
        This browser can&apos;t receive notifications. On iPhone, add the site to your Home Screen first, then open it from there.
      </p>
    );
  if (phase === "not_set_up")
    return <p className="text-sm text-muted">Not set up on the server yet (needs the notification keys and the one-time database step).</p>;
  if (phase === "blocked")
    return <p className="text-sm text-warn">Notifications are blocked for this site. Allow them in your phone or browser settings, then come back.</p>;

  return (
    <div className="flex flex-col gap-3">
      {phase === "off" ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">Get a buzz on this device. You choose which kinds after turning it on.</p>
          <button type="button" onClick={turnOn} disabled={busy} className={btn}>
            Turn on notifications
          </button>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {PUSH_TYPES.map((t) => (
              <li key={t}>
                <label className="flex min-h-[44px] items-center gap-3 text-sm text-text">
                  <input type="checkbox" className="h-5 w-5" checked={prefs[t]} onChange={(e) => void toggle(t, e.target.checked)} />
                  <span>
                    {PUSH_TYPE_INFO[t].emoji} {PUSH_TYPE_INFO[t].title}
                    <span className="block text-xs text-muted">{PUSH_TYPE_INFO[t].help}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={sendTest} disabled={busy} className={btn}>
              Send a test
            </button>
            <button type="button" onClick={turnOff} disabled={busy} className={btn}>
              Turn off on this device
            </button>
          </div>
          <p className="text-xs text-muted">This is saved per device, so your phone and laptop can differ.</p>
        </>
      )}
    </div>
  );
}
