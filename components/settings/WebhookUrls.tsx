"use client";

import { useState, useSyncExternalStore } from "react";
import { isPrivacyOn, onPrivacyChange } from "@/lib/privacy";
import { toast } from "@/lib/toast";
import { plainBtn, goldBtn } from "./SettingCard";

type Kind = "sector" | "stocks";

const HOOKS: { kind: Kind; emoji: string; title: string; usedBy: string; message: string }[] = [
  {
    kind: "sector",
    emoji: "🧭",
    title: "Sector board webhook",
    usedBy: "For the India Sector board alert (the weekly Friday one).",
    message: "Leave the alert's message as your indicator sends it.",
  },
  {
    kind: "stocks",
    emoji: "📈",
    title: "Stock alerts webhook",
    usedBy: "For stock alerts, India and US (Stage 2 and any price alert you set by hand).",
    message: "Any message works: your indicator's JSON, the template on the TV Alerts page, or plain words.",
  },
];

const noop = () => () => {};
const PATH = "/api/webhooks/tradingview";
const MASK = "••••••••••••";

/**
 * Settings > Alert health: the two TradingView webhook URLs, each with Copy
 * and Show. The secret is masked by default, fetched only when either signed-in
 * account presses Copy or Show (never in the page HTML), and Show is off while
 * privacy mode is on.
 */
export function WebhookUrls() {
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const privacy = useSyncExternalStore(onPrivacyChange, isPrivacyOn, () => false);
  const [revealed, setShown] = useState<Partial<Record<Kind, string>>>({});
  // Privacy mode hides any revealed secret again.
  const shown = privacy ? {} : revealed;

  async function fetchUrl(kind: Kind): Promise<string> {
    const res = await fetch(`/api/admin/webhook-url?for=${kind}`, { cache: "no-store" });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) throw new Error(data.error ?? "failed");
    return data.url;
  }

  async function copy(kind: Kind, title: string) {
    try {
      const url = shown[kind] ?? (await fetchUrl(kind));
      await navigator.clipboard.writeText(url);
      toast(`${title} URL copied (with your secret) - paste it into TradingView`);
    } catch (e) {
      const msg = e instanceof Error && e.message.includes("WEBHOOK_SECRET") ? "The webhook secret isn't set on the server" : "Couldn't copy the URL";
      toast(msg, "error");
    }
  }

  async function toggle(kind: Kind) {
    if (shown[kind]) {
      setShown((s) => ({ ...s, [kind]: undefined }));
      return;
    }
    try {
      const url = await fetchUrl(kind);
      setShown((s) => ({ ...s, [kind]: url }));
    } catch {
      toast("Couldn't load the URL", "error");
    }
  }

  return (
    <div
      className="mt-4 flex max-h-[340px] flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl pr-1 [scrollbar-width:thin]"
      data-privacy-skip
      tabIndex={0}
      aria-label="TradingView webhook URLs (scrolls)"
    >
      {HOOKS.map((h) => {
        const masked = `${origin}${PATH}?for=${h.kind}&secret=${MASK}`;
        const url = shown[h.kind];
        return (
          <section key={h.kind} className="min-w-0 shrink-0 rounded-xl border border-border bg-panel-alt/70 p-3" aria-label={h.title}>
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true">{h.emoji}</span>
              {h.title}
            </div>
            <p className="mt-0.5 text-xs text-muted">{h.usedBy}</p>
            <code className="mt-2 block break-all rounded-lg border border-border bg-field p-2.5 text-xs" aria-live="polite">
              {url ?? masked}
            </code>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => copy(h.kind, h.title)} className={goldBtn}>
                Copy URL
              </button>
              <button
                type="button"
                onClick={() => toggle(h.kind)}
                disabled={privacy}
                className={`${plainBtn} disabled:opacity-50`}
                title={privacy ? "Turn privacy mode off to show the secret" : undefined}
              >
                {url ? "Hide secret" : "Show"}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-muted">{h.message}</p>
          </section>
        );
      })}
      <div className="shrink-0 rounded-xl border border-border p-3 text-xs text-muted">
        <div className="mb-1 font-semibold text-text">How to paste it into TradingView</div>
        <ol className="list-decimal space-y-0.5 pl-4">
          <li>Press Copy URL on the card that matches your alert (Sector board or Stock alerts).</li>
          <li>In TradingView, open the alert (the clock icon, then edit the alert).</li>
          <li>Go to Notifications, tick Webhook URL, and paste.</li>
          <li>Save. The next alert shows up under This week here.</li>
        </ol>
        <p className="mt-1.5">Keep the secret private: anyone with the full URL can send alerts to your site.</p>
      </div>
    </div>
  );
}
