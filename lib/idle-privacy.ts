/*
 * Auto-hide amounts when the app sits idle (audit, Dec 2026). A per-device
 * choice kept in localStorage: minutes of no touch/keys before privacy mode
 * switches on, or 0 for never. Default 5 minutes.
 */
export const IDLE_KEY = "mj_idle_privacy_min";
export const IDLE_CHOICES = [0, 2, 5, 15, 30] as const;
export const IDLE_DEFAULT = 5;
const EVENT = "mj-idle-privacy-change";

export function readIdleMinutes(): number {
  try {
    const raw = window.localStorage.getItem(IDLE_KEY);
    if (raw === null) return IDLE_DEFAULT;
    const n = Number(raw);
    return (IDLE_CHOICES as readonly number[]).includes(n) ? n : IDLE_DEFAULT;
  } catch {
    return IDLE_DEFAULT;
  }
}

export function writeIdleMinutes(min: number): void {
  try {
    window.localStorage.setItem(IDLE_KEY, String(min));
  } catch {
    // private mode etc. - the default still applies
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: min }));
}

export function onIdleMinutesChange(cb: (min: number) => void): () => void {
  const handler = (e: Event) => cb((e as CustomEvent<number>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

/** True when the time away (ms) is long enough to hide amounts. */
export function shouldHide(idleMs: number, minutes: number): boolean {
  return minutes > 0 && idleMs >= minutes * 60_000;
}
