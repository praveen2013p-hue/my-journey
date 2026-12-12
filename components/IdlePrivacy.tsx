"use client";

import { useEffect } from "react";
import { isPrivacyOn, setPrivacy } from "@/lib/privacy";
import { onIdleMinutesChange, readIdleMinutes, shouldHide } from "@/lib/idle-privacy";
import { toast } from "@/lib/toast";

/**
 * Switches privacy mode on after a stretch with no touch or keys, and when
 * the app comes back after being in the background that long - like a
 * banking app hiding balances. Choice in Settings > Security.
 */
export function IdlePrivacy() {
  useEffect(() => {
    let minutes = readIdleMinutes();
    let lastActive = Date.now();
    let hiddenAt: number | null = null;

    function hide(reason: string) {
      if (isPrivacyOn()) return;
      setPrivacy(true);
      toast(`Amounts hidden ${reason}. Tap the eye to show them.`, "info", 5000);
    }
    function active() {
      lastActive = Date.now();
    }
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible" && shouldHide(Date.now() - lastActive, minutes)) {
        hide(`after ${minutes} quiet minutes`);
        lastActive = Date.now();
      }
    }, 15_000);
    function onVisibility() {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else {
        if (hiddenAt !== null && shouldHide(Date.now() - hiddenAt, minutes)) hide("while you were away");
        hiddenAt = null;
        lastActive = Date.now();
      }
    }
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const ev of events) window.addEventListener(ev, active, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    const off = onIdleMinutesChange((m) => {
      minutes = m;
      lastActive = Date.now();
    });
    return () => {
      window.clearInterval(tick);
      for (const ev of events) window.removeEventListener(ev, active, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      off();
    };
  }, []);
  return null;
}
