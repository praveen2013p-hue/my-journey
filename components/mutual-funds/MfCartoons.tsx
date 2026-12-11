/**
 * Mutual fund cartoons (DECISIONS.md, "Mutual Funds redesign"): inline
 * SVG animated by CSS in mf.css / nps.css, no animation library. All are
 * decorative (aria-hidden) and carry no amounts, so privacy mode has
 * nothing to hide here. Animations only run with
 * prefers-reduced-motion: no-preference.
 */

const SNOW = "#eef3fb";
const SNOW_SHADE = "#c9d6ea";
const INK = "#3b2a1a";
const GOLD = "#e3c173";
const GOLD_DARK = "#a07a2c";

function rnd(i: number): number {
  const x = Math.sin(i * 12.9898 + 7.233) * 43758.5453;
  return x - Math.floor(x);
}

function Pine({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-2" y="-6" width="4" height="8" fill="#6b4a2b" />
      <path d="M0 -40 L14 -14 L-14 -14Z M0 -30 L17 -4 L-17 -4Z" fill="#2f6a3a" />
      <path d="M0 -40 L6 -29 L-6 -29Z" fill={SNOW} opacity="0.9" />
    </g>
  );
}

/**
 * Overview hero: a snowball of money rolling down a hill. It gets bigger
 * as the portfolio grows towards the goal, wears one gold coin per year
 * of investing, and sparkles once for every 10% the market has added.
 */
export function Snowball({ size, coins, sparkles }: { size: number; coins: number; sparkles: number }) {
  const s = Math.max(0, Math.min(1, size));
  const r = 16 + 46 * Math.pow(s, 0.8);
  const cx = 168;
  // Hill: y = 70 + 0.42 x (top-left to bottom-right); ball sits on it.
  const groundY = 70 + 0.42 * cx;
  const cy = groundY - r * 1.08;
  const coinList = Array.from({ length: Math.min(12, coins) }, (_, i) => {
    const a = (i / Math.max(1, Math.min(12, coins))) * Math.PI * 2 + rnd(i) * 0.6;
    const d = r * (0.45 + 0.35 * rnd(i + 3));
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  });
  return (
    <svg viewBox="0 0 300 230" className="mf-scene" aria-hidden="true">
      <defs>
        <linearGradient id="mf-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#24344f" />
          <stop offset="100%" stopColor="#3d4f6e" />
        </linearGradient>
        <radialGradient id="mf-ball" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor={SNOW} />
          <stop offset="100%" stopColor={SNOW_SHADE} />
        </radialGradient>
        <clipPath id="mf-snow-clip">
          <rect x="0" y="0" width="300" height="230" rx="18" />
        </clipPath>
      </defs>
      <g clipPath="url(#mf-snow-clip)">
        <rect x="0" y="0" width="300" height="230" fill="url(#mf-sky)" />
        <circle cx="250" cy="40" r="16" fill="#f3e3b0" opacity="0.9" />
        {Array.from({ length: 18 }, (_, i) => (
          <circle
            key={i}
            className="mf-snow"
            cx={20 + rnd(i) * 290}
            cy={rnd(i + 40) * 40}
            r={1 + rnd(i + 9) * 1.6}
            fill="#fff"
            opacity="0.8"
            style={{ animationDelay: `${-rnd(i + 20) * 7}s`, animationDuration: `${5 + rnd(i + 30) * 4}s` }}
          />
        ))}
        <path d="M-10 230 L-10 55 Q60 70 150 120 T310 170 L310 230Z" fill="#9fb3cf" opacity="0.35" />
        <Pine x={40} y={98} s={0.9} />
        <Pine x={70} y={110} s={0.7} />
        <Pine x={268} y={196} s={1.1} />
        <path d="M-10 230 L-10 66 L310 196 L310 230Z" fill={SNOW} />
        <path d="M-10 66 L310 196" stroke={SNOW_SHADE} strokeWidth="3" />
        {/* trail the ball has pressed into the snow */}
        <path d={`M10 ${74 + 0.42 * 10} L${cx - r * 0.6} ${groundY - 2}`} stroke={SNOW_SHADE} strokeWidth={r * 0.5} strokeLinecap="round" opacity="0.55" />
        <ellipse cx={cx + 4} cy={groundY + 2} rx={r * 0.95} ry={r * 0.18} fill="#7f93b3" opacity="0.35" />
        <g className="mf-roll-x">
          <g transform={`translate(${cx} ${cy})`}>
            <g className="mf-roll">
              <circle r={r} fill="url(#mf-ball)" stroke={SNOW_SHADE} strokeWidth="2" />
              <path d={`M${-r * 0.7} ${-r * 0.2} Q0 ${-r * 0.75} ${r * 0.7} ${-r * 0.1}`} stroke={SNOW_SHADE} strokeWidth="2" fill="none" />
              <path d={`M${-r * 0.5} ${r * 0.45} Q${r * 0.1} ${r * 0.1} ${r * 0.6} ${r * 0.5}`} stroke={SNOW_SHADE} strokeWidth="1.6" fill="none" />
              {coinList.map((c, i) => (
                <g key={i} transform={`translate(${c.x} ${c.y})`}>
                  <circle r={Math.max(3.5, r * 0.12)} fill={GOLD} stroke={GOLD_DARK} strokeWidth="1.2" />
                </g>
              ))}
            </g>
            {/* face stays upright while the ball rolls */}
            <g>
              <circle cx={-r * 0.25} cy={-r * 0.12} r={Math.max(1.8, r * 0.06)} fill={INK} className="nps-blink" />
              <circle cx={r * 0.18} cy={-r * 0.12} r={Math.max(1.8, r * 0.06)} fill={INK} className="nps-blink" />
              <path d={`M${-r * 0.18} ${r * 0.12} Q${-r * 0.03} ${r * 0.26} ${r * 0.12} ${r * 0.12}`} stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
              <path d={`M${-r * 0.03} ${-r * 0.02} l${r * 0.22} ${r * 0.05} l${-r * 0.22} ${r * 0.05}Z`} fill="#e58a3a" />
            </g>
          </g>
        </g>
        {Array.from({ length: Math.min(8, sparkles) }, (_, i) => {
          const a = -Math.PI * 0.9 + (i / 8) * Math.PI * 0.9;
          const d = r + 14 + rnd(i + 5) * 10;
          return (
            <g key={i} transform={`translate(${cx + Math.cos(a) * d} ${cy + Math.sin(a) * d})`}>
              <path className="mf-sparkle" style={{ animationDelay: `${i * 0.3}s` }} d="M0 -6 L1.5 -1.5 L6 0 L1.5 1.5 L0 6 L-1.5 1.5 L-6 0 L-1.5 -1.5Z" fill={GOLD} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/**
 * The money tank: water = the portfolio. Returns pour in from the top
 * (and SIPs, in the growth phase); the SWP drips out of the tap. The
 * level is `level` (0-1) and the water turns amber / red when the plan
 * is at risk.
 */
export function MoneyTank({
  level,
  tone = "green",
  inflow = true,
  outflow = true,
  sipIn = false,
}: {
  level: number;
  tone?: "green" | "amber" | "red";
  inflow?: boolean;
  outflow?: boolean;
  sipIn?: boolean;
}) {
  const l = Math.max(0, Math.min(1, level));
  const top = 40;
  const bottom = 186;
  const h = bottom - top;
  const water = tone === "green" ? "#4fa3c7" : tone === "amber" ? "#d9a441" : "#d0614f";
  const waterDeep = tone === "green" ? "#2f7aa0" : tone === "amber" ? "#a97b22" : "#9c3d30";
  return (
    <svg viewBox="0 0 240 210" className="mf-scene" aria-hidden="true">
      <defs>
        <clipPath id="mf-tank-clip">
          <rect x="52" y={top} width="136" height={h} rx="16" />
        </clipPath>
        <linearGradient id={`mf-water-${tone}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={water} />
          <stop offset="100%" stopColor={waterDeep} />
        </linearGradient>
      </defs>
      {/* stand */}
      <rect x="66" y="186" width="10" height="18" fill="#5b4a3a" />
      <rect x="164" y="186" width="10" height="18" fill="#5b4a3a" />
      <rect x="52" y={top} width="136" height={h} rx="16" fill="#ffffff" opacity="0.06" stroke="#9aa7b8" strokeWidth="3" />
      <g clipPath="url(#mf-tank-clip)">
        <g className="mf-level" style={{ transform: `translateY(${(1 - l) * h}px)` }}>
          <rect x="40" y={top} width="170" height={h + 10} fill={`url(#mf-water-${tone})`} className="mf-fill" />
          <g className="nps-wave">
            <path d={`M-20 ${top} q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V${top + 8} H-20Z`} fill="#bfe3f2" opacity="0.55" />
          </g>
          {Array.from({ length: 5 }, (_, i) => (
            <circle key={i} className="nps-bubble" style={{ animationDelay: `${i * 0.5}s` }} cx={72 + i * 22} cy={top + h * 0.6} r={2 + (i % 2)} fill="#e6f6fc" opacity="0.6" />
          ))}
        </g>
      </g>
      {/* glass shine and scale */}
      <path d={`M66 ${top + 14} V${bottom - 20}`} stroke="#fff" strokeOpacity="0.25" strokeWidth="5" strokeLinecap="round" />
      {[0.25, 0.5, 0.75].map((t) => (
        <line key={t} x1="176" x2="186" y1={bottom - h * t} y2={bottom - h * t} stroke="#9aa7b8" strokeWidth="2" />
      ))}
      {/* returns rain in from the cloud */}
      {inflow && (
        <g>
          <g className="nps-drift" style={{ animationDuration: "9s" }}>
            <path d="M70 22 a10 10 0 0 1 18 -8 a13 13 0 0 1 24 4 a9 9 0 0 1 2 18 h-40 a8 8 0 0 1 -4 -14Z" fill="#dfe7f2" />
          </g>
          {[86, 98, 110].map((x, i) => (
            <path key={x} className="mf-drip" style={{ animationDelay: `${i * 0.45}s` }} d={`M${x} 38 q3 5 0 7 q-3 -2 0 -7Z`} fill="#7cc4e3" />
          ))}
        </g>
      )}
      {/* SIP pipe pouring in */}
      {sipIn && (
        <g>
          <path d="M150 8 H170 V30" fill="none" stroke="#7d8896" strokeWidth="9" strokeLinejoin="round" />
          <path className="mf-stream" d={`M170 34 V${top + h * (1 - l) + 4}`} stroke={GOLD} strokeWidth="5" strokeDasharray="5 3" strokeLinecap="round" />
        </g>
      )}
      {/* SWP tap */}
      <path d="M188 160 H210 V170" fill="none" stroke="#7d8896" strokeWidth="9" strokeLinejoin="round" />
      <rect x="196" y="150" width="8" height="8" rx="2" fill="#a0aab6" />
      {outflow && l > 0.01 &&
        [0, 1, 2].map((i) => (
          <g key={i} className="mf-drip" style={{ animationDelay: `${i * 0.45}s` }}>
            <circle cx="210" cy="178" r="4.5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1" />
          </g>
        ))}
    </svg>
  );
}

/** Small icon-style scene for the Invested funds teaser and empty state: a basket of coins. */
export function FundBasket({ count = 3 }: { count?: number }) {
  const n = Math.max(1, Math.min(7, count));
  return (
    <svg viewBox="0 0 120 100" className="mf-scene" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <g key={i} className="nps-bob" style={{ animationDelay: `${i * 0.25}s` }}>
          <circle cx={30 + ((i * 11) % 60)} cy={40 - (i % 3) * 6} r="9" fill={["#5fae69", "#c9a24a", "#6c8ec9", "#a77bd1", "#3f8f7a", "#e3c173", "#b98a5a"][i]} stroke={INK} strokeWidth="1.5" />
        </g>
      ))}
      <path d="M14 48 H106 L96 90 H24Z" fill="#b07a45" stroke={INK} strokeWidth="2" />
      <path d="M22 60 H98 M26 74 H94" stroke={INK} strokeWidth="1.4" opacity="0.5" />
      <path d="M34 48 Q60 8 86 48" fill="none" stroke={INK} strokeWidth="3" />
    </svg>
  );
}
