import { LOOK_COOKIE, THEME_COOKIE, isLook, lookInfo, resolveLook, type LookId } from "./looks";

export type Theme = "dark" | "light";

/** The base mode the page is showing right now (<html data-theme>). */
export function currentTheme(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

/** The full look the page is showing right now (<html data-look>). */
export function currentLook(): LookId {
  if (typeof document === "undefined") return "classic-dark";
  const el = document.documentElement;
  return resolveLook(el.getAttribute("data-look"), el.getAttribute("data-theme"));
}

const LOOK_EVENT = "mj-look-change";

/** Puts a look on the page and in the cookies (no saving). */
export function stampLook(look: LookId): void {
  const el = document.documentElement;
  const mode = lookInfo(look).mode;
  el.setAttribute("data-theme", mode);
  el.setAttribute("data-look", look);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", lookInfo(look).themeColor);
  try {
    document.cookie = `${THEME_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
    document.cookie = `${LOOK_COOKIE}=${look}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // ignore
  }
}

/** Switches the look at once (attributes + cookies), then saves it for this login - best-effort. */
export function applyLook(look: LookId): void {
  if (!isLook(look)) return;
  stampLook(look);
  window.dispatchEvent(new CustomEvent(LOOK_EVENT, { detail: look }));
  fetch("/api/settings/theme", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ look }),
  }).catch(() => {
    // best-effort; the cookie + DOM update already give instant feedback
  });
}

/** Day/night flip (sidebar button): each look has a partner of the other mode. */
export function toggleDayNight(): void {
  applyLook(lookInfo(currentLook()).partner);
}

export function onLookChange(cb: (l: LookId) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<LookId>).detail);
  window.addEventListener(LOOK_EVENT, h);
  return () => window.removeEventListener(LOOK_EVENT, h);
}

/** Kept for charts and older callers: fires with the base mode on any look change. */
export function onThemeChange(cb: (t: Theme) => void): () => void {
  return onLookChange((l) => cb(lookInfo(l).mode));
}
