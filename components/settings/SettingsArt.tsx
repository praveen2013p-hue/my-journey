/**
 * Small friendly scenes for the Settings tabs (DECISIONS.md, "Settings
 * redesign"), same style as the NPS / Net Worth cartoons: plain inline SVG
 * animated by settings.css, every animation behind
 * prefers-reduced-motion: no-preference, all decorative (aria-hidden).
 */

const INK = "#3b2a1a";
const GOLD = "#e3c173";
const GOLD_DARK = "#a07a2c";
const SKY = "#7fb0d9";
const GREEN = "#5fbf8a";

/** Overview: a little control room - two gears turning behind a status screen. */
export function ControlRoomArt({ healthy }: { healthy: boolean }) {
  const dot = healthy ? GREEN : GOLD;
  return (
    <svg viewBox="0 0 220 150" className="set-scene" aria-hidden="true">
      <ellipse cx="110" cy="138" rx="86" ry="7" fill="currentColor" opacity="0.08" />
      <g className="set-spin" style={{ transformOrigin: "52px 52px" }}>
        <Gear cx={52} cy={52} r={26} teeth={8} />
      </g>
      <g className="set-spin-rev" style={{ transformOrigin: "86px 30px" }}>
        <Gear cx={86} cy={30} r={15} teeth={6} />
      </g>
      {/* screen */}
      <rect x="70" y="56" width="120" height="74" rx="12" fill="#1f2630" stroke={INK} strokeWidth="3" />
      <rect x="78" y="64" width="104" height="50" rx="7" fill="#0f141b" />
      <polyline
        className="set-pulse-line"
        points="84,96 100,96 106,82 114,108 122,74 130,96 146,96 152,88 158,96 176,96"
        fill="none"
        stroke={dot}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="set-blink" cx="170" cy="122" r="3.5" fill={dot} />
      <circle cx="158" cy="122" r="3.5" fill={GOLD} opacity="0.5" />
      <circle cx="146" cy="122" r="3.5" fill={SKY} opacity="0.5" />
      <rect x="120" y="130" width="20" height="8" fill={INK} />
      <g className="set-twinkle">
        <path d="M196 26 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill={GOLD} />
      </g>
      <g className="set-twinkle" style={{ animationDelay: "0.8s" }}>
        <path d="M20 108 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill={GOLD} opacity="0.8" />
      </g>
    </svg>
  );
}

function Gear({ cx, cy, r, teeth }: { cx: number; cy: number; r: number; teeth: number }) {
  return (
    <g>
      {Array.from({ length: teeth }, (_, i) => (
        <rect
          key={i}
          x={cx - r * 0.18}
          y={cy - r - r * 0.28}
          width={r * 0.36}
          height={r * 0.5}
          rx="2"
          fill={GOLD}
          stroke={GOLD_DARK}
          strokeWidth="1.5"
          transform={`rotate(${(360 / teeth) * i} ${cx} ${cy})`}
        />
      ))}
      <circle cx={cx} cy={cy} r={r} fill={GOLD} stroke={GOLD_DARK} strokeWidth="2" />
      <circle cx={cx} cy={cy} r={r * 0.38} fill="#1f2630" stroke={GOLD_DARK} strokeWidth="2" />
    </g>
  );
}

/** Security: a shield whose lock closes, with a ring that fills to the score. */
export function ShieldArt({ done, total }: { done: number; total: number }) {
  const pct = total ? done / total : 0;
  const c = 2 * Math.PI * 58;
  const good = pct >= 0.8;
  return (
    <svg viewBox="0 0 160 150" className="set-scene" aria-hidden="true">
      <circle cx="80" cy="72" r="58" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="8" />
      <circle
        className="set-ring"
        cx="80"
        cy="72"
        r="58"
        fill="none"
        stroke={good ? GREEN : GOLD}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform="rotate(-90 80 72)"
      />
      <g className="set-bob">
        <path d="M80 26 L114 38 V70 C114 94 98 110 80 118 C62 110 46 94 46 70 V38 Z" fill={good ? "#2f6b4f" : "#5a4520"} stroke={INK} strokeWidth="3" />
        <path d="M80 34 L106 43 V70 C106 89 94 102 80 109 Z" fill="#ffffff" opacity="0.12" />
        {/* lock */}
        <g className="set-lock-shackle">
          <path d="M70 70 V62 a10 10 0 0 1 20 0 V70" fill="none" stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
        </g>
        <rect x="64" y="68" width="32" height="26" rx="5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="2" />
        <circle cx="80" cy="79" r="3.5" fill={INK} />
        <rect x="78.5" y="80" width="3" height="8" rx="1.5" fill={INK} />
      </g>
      <g className="set-twinkle">
        <path d="M134 22 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill={GOLD} />
      </g>
    </svg>
  );
}

/** Backups: files drop into a safe every night under a moon. */
export function SafeArt({ running }: { running: boolean }) {
  return (
    <svg viewBox="0 0 200 150" className="set-scene" aria-hidden="true">
      <ellipse cx="100" cy="140" rx="70" ry="6" fill="currentColor" opacity="0.08" />
      <g className="set-drift">
        <path d="M160 18 a16 16 0 1 0 14 24 a13 13 0 1 1 -14 -24z" fill={GOLD} opacity="0.9" />
      </g>
      <g className="set-twinkle"><circle cx="36" cy="24" r="2.5" fill={GOLD} /></g>
      <g className="set-twinkle" style={{ animationDelay: "1.1s" }}><circle cx="128" cy="14" r="2" fill={GOLD} /></g>
      {running && (
        <>
          <g className="set-file-drop">
            <File x={86} y={8} />
          </g>
          <g className="set-file-drop" style={{ animationDelay: "1.3s" }}>
            <File x={100} y={8} />
          </g>
        </>
      )}
      <rect x="52" y="62" width="96" height="74" rx="10" fill="#3a4250" stroke={INK} strokeWidth="3" />
      <rect x="60" y="70" width="80" height="58" rx="6" fill="#4a5363" />
      <rect x="84" y="56" width="32" height="8" rx="3" fill={INK} />
      <g className="set-dial" style={{ transformOrigin: "100px 99px" }}>
        <circle cx="100" cy="99" r="15" fill={GOLD} stroke={GOLD_DARK} strokeWidth="2" />
        <rect x="98.5" y="86" width="3" height="10" rx="1.5" fill={INK} />
      </g>
      <circle cx="128" cy="80" r="4" fill={running ? GREEN : "#d26d5f"} className={running ? "set-blink" : undefined} />
    </svg>
  );
}

function File({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path d={`M${x} ${y} h12 l6 6 v18 h-18 z`} fill="#f5efe1" stroke={INK} strokeWidth="1.5" />
      <path d={`M${x + 3} ${y + 12} h11 M${x + 3} ${y + 17} h11`} stroke={GOLD_DARK} strokeWidth="1.5" />
    </g>
  );
}

/** Trading data: a dish catching signal waves from the market. */
export function DishArt({ live }: { live: boolean }) {
  return (
    <svg viewBox="0 0 200 150" className="set-scene" aria-hidden="true">
      <ellipse cx="90" cy="140" rx="64" ry="6" fill="currentColor" opacity="0.08" />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          className="set-wave"
          style={{ animationDelay: `${i * 0.5}s` }}
          d={`M${150 + i * 12} ${34 - i * 8} a${30 + i * 12} ${30 + i * 12} 0 0 1 ${10 + i * 4} ${34 + i * 12}`}
          fill="none"
          stroke={live ? GREEN : GOLD}
          strokeWidth="3"
          strokeLinecap="round"
        />
      ))}
      <rect x="80" y="104" width="20" height="34" fill={INK} />
      <rect x="64" y="132" width="52" height="8" rx="3" fill={INK} />
      <g className="set-sway" style={{ transformOrigin: "90px 104px" }}>
        <path d="M44 58 A54 54 0 0 0 136 96 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="2.5" />
        <path d="M60 64 A40 40 0 0 0 124 90" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="3" />
        <line x1="90" y1="77" x2="128" y2="50" stroke={INK} strokeWidth="3" />
        <circle cx="130" cy="48" r="6" fill={live ? GREEN : SKY} className="set-blink" />
      </g>
      {/* little candles */}
      <g opacity="0.7">
        <rect x="20" y="96" width="6" height="18" fill={GREEN} />
        <rect x="30" y="88" width="6" height="22" fill={GREEN} />
        <rect x="40" y="100" width="6" height="12" fill="#d26d5f" />
      </g>
    </svg>
  );
}

/** You & look: a paint palette with a brush that dabs. */
export function PaletteArt() {
  return (
    <svg viewBox="0 0 200 150" className="set-scene" aria-hidden="true">
      <ellipse cx="100" cy="140" rx="66" ry="6" fill="currentColor" opacity="0.08" />
      <g className="set-bob">
        <path
          d="M100 28 C146 28 176 56 172 88 C170 104 154 104 146 100 C136 95 128 104 134 116 C140 128 124 136 100 136 C58 136 28 110 28 80 C28 50 60 28 100 28 Z"
          fill="#f5efe1"
          stroke={INK}
          strokeWidth="3"
        />
        <circle cx="66" cy="66" r="10" fill={GOLD} />
        <circle cx="100" cy="52" r="10" fill={SKY} />
        <circle cx="136" cy="64" r="10" fill={GREEN} />
        <circle cx="60" cy="100" r="10" fill="#d26d5f" />
        <circle cx="92" cy="112" r="10" fill="#1f2630" />
      </g>
      <g className="set-brush" style={{ transformOrigin: "176px 34px" }}>
        <rect x="150" y="8" width="8" height="58" rx="4" fill={GOLD_DARK} transform="rotate(35 154 37)" />
        <path d="M128 70 l10 -14 8 6 -8 14 z" fill={SKY} stroke={INK} strokeWidth="1.5" />
      </g>
    </svg>
  );
}
