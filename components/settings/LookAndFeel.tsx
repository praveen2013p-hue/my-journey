"use client";

import { useEffect, useState } from "react";
import { isPrivacyOn, onPrivacyChange, setPrivacy } from "@/lib/privacy";
import { LOOKS, type LookId, type LookInfo } from "@/lib/looks";
import { applyLook, currentLook, onLookChange } from "@/lib/theme-client";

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
  const [look, setLook] = useState<LookId>("classic-dark");
  const [privacy, setPriv] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    // Sync from what the root layout stamped on <html> server-side.
    /* eslint-disable react-hooks/set-state-in-effect */
    setLook(currentLook());
    setPriv(isPrivacyOn());
    /* eslint-enable react-hooks/set-state-in-effect */
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onMq);
    const offP = onPrivacyChange(setPriv);
    const offT = onLookChange(setLook);
    return () => {
      mq.removeEventListener("change", onMq);
      offP();
      offT();
    };
  }, []);

  function pickLook(l: LookId) {
    setLook(l);
    applyLook(l);
  }

  return (
    <div className="divide-y divide-border">
      <div className="pb-4">
        <div className="text-sm font-semibold text-text">Look of the whole site</div>
        <div className="mt-0.5 text-xs leading-relaxed text-muted">
          Changes colours, backgrounds, cards, charts and the sidebar on every page. Saved for your login, on every device. The
          sun/moon button in the sidebar flips between a look&apos;s day and night partner.
        </div>
        <div role="radiogroup" aria-label="Look of the whole site" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {LOOKS.map((l) => (
            <LookCard key={l.id} info={l} selected={look === l.id} onPick={() => pickLook(l.id)} />
          ))}
        </div>
      </div>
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

/** A tiny painted preview of a look: its sky, sidebar, hero bar and a growing chart. */
function LookCard({ info, selected, onPick }: { info: LookInfo; selected: boolean; onPick: () => void }) {
  const { bg, panel, accent, grow, sky } = info.swatch;
  const light = info.mode === "light";
  const ink = light ? "#2c1d13" : "#eceaf2";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      data-privacy-skip
      className={`set-look-card group text-left ${selected ? "is-selected" : ""}`}
    >
      <svg viewBox="0 0 220 110" className="block h-auto w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`lk-sky-${info.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={sky} />
            <stop offset="0.7" stopColor={bg} />
          </linearGradient>
          <linearGradient id={`lk-area-${info.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={grow} stopOpacity="0.45" />
            <stop offset="1" stopColor={grow} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="220" height="110" fill={`url(#lk-sky-${info.id})`} />
        {info.id === "sunrise" && <circle cx="196" cy="10" r="22" fill="#ffd27a" opacity="0.8" />}
        {info.id === "moonlit" && (
          <g>
            <path d="M196 6a12 12 0 1 0 10 19 10 10 0 1 1-10-19z" fill="#fbf0cf" opacity="0.9" />
            <circle cx="150" cy="10" r="0.9" fill="#fff" />
            <circle cx="120" cy="20" r="0.7" fill="#fff" opacity="0.7" />
            <circle cx="170" cy="30" r="0.8" fill="#fff" opacity="0.8" />
          </g>
        )}
        {info.id === "forest" && (
          <path d="M44 110l10-22 10 22zm16 0l14-32 14 32zm26 0l9-18 9 18zm96 0l12-28 12 28zm20 0l9-20 9 20z" fill={grow} opacity="0.18" />
        )}
        {info.id === "sunrise" && <path d="M44 110c40-18 90-20 176-6v6z" fill="#f7c08e" opacity="0.5" />}
        {info.id === "moonlit" && (
          <path d="M44 110c6-10 10-22 12-32 3 12 7 22 14 30 5-12 8-24 9-34 4 14 9 26 18 36zm120 0c5-8 8-18 9-28 4 12 9 22 17 28z" fill="#122a2c" />
        )}
        {/* sidebar */}
        <rect width="40" height="110" fill={light ? "#ffffff" : bg} opacity={light ? 0.85 : 0.9} />
        <rect x="8" y="10" width="14" height="14" rx="4" fill={accent} />
        <rect x="8" y="34" width="24" height="5" rx="2.5" fill={accent} opacity="0.55" />
        <rect x="8" y="46" width="20" height="4" rx="2" fill={ink} opacity="0.25" />
        <rect x="8" y="56" width="22" height="4" rx="2" fill={ink} opacity="0.25" />
        <rect x="8" y="66" width="18" height="4" rx="2" fill={ink} opacity="0.25" />
        {/* hero */}
        <rect x="50" y="10" width="160" height="26" rx="6" fill={panel} stroke={accent} strokeOpacity="0.35" />
        <rect x="58" y="16" width="22" height="3" rx="1.5" fill={accent} />
        <rect x="58" y="23" width="56" height="6" rx="3" fill={ink} opacity="0.85" />
        {/* card with growing chart */}
        <rect x="50" y="44" width="104" height="56" rx="6" fill={panel} stroke={accent} strokeOpacity="0.2" />
        <path d="M58 90 L74 84 L88 86 L102 74 L116 77 L130 64 L146 56 L146 96 L58 96 Z" fill={`url(#lk-area-${info.id})`} />
        <path d="M58 90 L74 84 L88 86 L102 74 L116 77 L130 64 L146 56" fill="none" stroke={grow} strokeWidth="2" strokeLinecap="round" />
        <rect x="162" y="44" width="48" height="56" rx="6" fill={panel} stroke={accent} strokeOpacity="0.2" />
        <circle cx="186" cy="66" r="12" fill="none" stroke={accent} strokeWidth="4" strokeDasharray="52 80" transform="rotate(-90 186 66)" />
        <rect x="172" y="86" width="28" height="7" rx="3.5" fill={accent} />
      </svg>
      <span className="flex items-start gap-2 px-3 pb-3 pt-2.5">
        <span className="text-base leading-none" aria-hidden="true">{info.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold text-text">
            {info.name}
            <span className="rounded-full border border-border px-1.5 py-px text-[11px] font-medium uppercase tracking-wider text-muted">
              {info.mode === "light" ? "Day" : "Night"}
            </span>
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted">{info.tagline}</span>
        </span>
        <span className="set-look-check" aria-hidden="true">✓</span>
      </span>
    </button>
  );
}
