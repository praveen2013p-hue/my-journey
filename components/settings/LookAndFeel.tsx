"use client";

import { useEffect, useState } from "react";
import { isPrivacyOn, onPrivacyChange, setPrivacy } from "@/lib/privacy";
import { applyTheme, currentTheme, onThemeChange, type Theme } from "@/lib/theme-client";

function Row({ title, help, children }: { title: string; help: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-text">{title}</div>
        <div className="mt-0.5 text-xs leading-relaxed text-muted">{help}</div>
      </div>
      {children}
    </div>
  );
}

/**
 * Theme, privacy mode and motion in one place. Theme and privacy are the
 * same switches as the sidebar buttons (they stay in step through their
 * change events); motion only reports the device setting, which every
 * animation on the site already follows.
 */
export function LookAndFeel() {
  const [theme, setTheme] = useState<Theme>("dark");
  const [privacy, setPriv] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    // Sync from what the root layout stamped on <html> server-side.
    /* eslint-disable react-hooks/set-state-in-effect */
    setTheme(currentTheme());
    setPriv(isPrivacyOn());
    /* eslint-enable react-hooks/set-state-in-effect */
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onMq);
    const offP = onPrivacyChange(setPriv);
    const offT = onThemeChange(setTheme);
    return () => {
      mq.removeEventListener("change", onMq);
      offP();
      offT();
    };
  }, []);

  function pickTheme(t: Theme) {
    setTheme(t);
    applyTheme(t);
  }

  return (
    <div className="divide-y divide-border">
      <Row title="Colour theme" help="Dark is easier on the eyes at night. Saved for your login, on every device.">
        <div role="radiogroup" aria-label="Colour theme" className="flex shrink-0 rounded-xl border border-border-strong bg-panel-alt p-1">
          {(["dark", "light"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={theme === t}
              onClick={() => pickTheme(t)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                theme === t ? "bg-gold text-bg" : "text-muted hover:text-text"
              }`}
            >
              {t === "dark" ? "🌙 Dark" : "☀️ Light"}
            </button>
          ))}
        </div>
      </Row>
      <Row title="Hide money amounts" help="Turns every ₹ and $ figure into •••• (percentages stay). This browser only. Shortcut: Shift + H.">
        <button
          type="button"
          role="switch"
          aria-checked={privacy}
          aria-label="Hide money amounts"
          onClick={() => setPrivacy(!privacy)}
          className="set-switch"
        />
      </Row>
      <Row
        title="Animations"
        help={
          reduced
            ? "Your device asks for less motion, so the cartoons and slides stay still. Change it in your phone or computer's accessibility settings."
            : "On. They follow your device: turn on “Reduce motion” in its accessibility settings to keep everything still."
        }
      >
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            reduced ? "border-border-strong bg-chip-neutral text-muted" : "border-pos-border bg-pos-wash text-pos"
          }`}
        >
          {reduced ? "Still" : "Moving"}
        </span>
      </Row>
    </div>
  );
}
