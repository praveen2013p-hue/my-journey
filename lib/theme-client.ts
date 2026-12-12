export type Theme = "dark" | "light";

/** The theme the page is showing right now (<html data-theme>). */
export function currentTheme(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

const THEME_EVENT = "mj-theme-change";

/** Switches the theme at once (attribute + cookie), then saves it for this login - best-effort. */
export function applyTheme(next: Theme): void {
  document.documentElement.setAttribute("data-theme", next);
  try {
    document.cookie = `mj_theme=${next}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  fetch("/api/settings/theme", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ theme: next }),
  }).catch(() => {
    // best-effort; the cookie + DOM update already give instant feedback
  });
}

export function onThemeChange(cb: (t: Theme) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent<Theme>).detail);
  window.addEventListener(THEME_EVENT, h);
  return () => window.removeEventListener(THEME_EVENT, h);
}
