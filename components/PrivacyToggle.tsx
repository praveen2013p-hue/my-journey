"use client";

import { useEffect, useState } from "react";
import { isPrivacyOn, onPrivacyChange, setPrivacy } from "@/lib/privacy";
import { EyeIcon, EyeOffIcon } from "./icons";

/**
 * The privacy button: hides every money amount on the site (percentages stay)
 * and remembers the choice in this browser. Shortcut: Shift + H (PrivacyMask).
 */
export function PrivacyToggle({ className = "" }: { className?: string }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    // Sync from <html data-privacy> the root layout set server-side.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(isPrivacyOn());
    const off = onPrivacyChange(setOn);
    return () => {
      off();
    };
  }, []);

  const label = on ? "Show amounts" : "Hide amounts";
  return (
    <button
      type="button"
      onClick={() => setPrivacy(!on)}
      aria-label={label}
      aria-pressed={on}
      title={`${label} (Shift + H)`}
      className={`flex min-h-[40px] items-center justify-center rounded-md border px-2.5 ${
        on ? "border-gold/60 bg-gold/15 text-gold" : "border-border-strong bg-panel-alt text-muted hover:bg-panel"
      } ${className}`}
    >
      {on ? <EyeOffIcon /> : <EyeIcon />}
    </button>
  );
}
