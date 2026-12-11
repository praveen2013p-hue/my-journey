/**
 * Friendly NPS cartoons (DECISIONS.md, "NPS redesign"): plain inline SVG
 * animated by CSS in nps.css - no animation library, nothing to download.
 * Every animation sits behind prefers-reduced-motion: no-preference, and
 * every scene is decorative (aria-hidden) so it never carries an amount
 * the privacy mask would need to hide.
 */

const INK = "#3b2a1a";
const GOLD = "#e3c173";
const GOLD_DARK = "#a07a2c";

function Coin({ x, y, r = 9, className }: { x: number; y: number; r?: number; className?: string }) {
  return (
    <g className={className}>
      <circle cx={x} cy={y} r={r} fill={GOLD} stroke={GOLD_DARK} strokeWidth="2" />
      <circle cx={x} cy={y} r={r * 0.62} fill="none" stroke={GOLD_DARK} strokeWidth="1.2" opacity="0.7" />
      <text x={x} y={y + r * 0.36} textAnchor="middle" fontSize={r} fontWeight="700" fill={GOLD_DARK}>
        ₹
      </text>
    </g>
  );
}

/** Small deterministic "random" so the plant looks the same on every render. */
function rnd(i: number): number {
  const x = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
}

function Leaf({ x, y, angle, size, glow, delay }: { x: number; y: number; angle: number; size: number; glow?: boolean; delay: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <g className={`nps-leaf-pop ${glow ? "nps-leaf-new" : ""}`} style={{ animationDelay: `${delay}ms` }}>
        <path
          d={`M0 0 C ${size * 0.35} ${-size * 0.45} ${size * 0.85} ${-size * 0.4} ${size} 0 C ${size * 0.85} ${size * 0.4} ${size * 0.35} ${size * 0.45} 0 0Z`}
          fill={glow ? "#9be3a5" : "#5fae69"}
          stroke="#2f6a3a"
          strokeWidth="1.4"
        />
        <path d={`M0 0 L ${size * 0.85} 0`} stroke="#2f6a3a" strokeWidth="0.9" opacity="0.6" />
      </g>
    </g>
  );
}

/**
 * Overview hero: a potted sapling that grows with what you put in
 * (`plantGrowth`): one leaf for each month, a taller stem, branches and a
 * crown as the years add up, and fruit for every 5% the market has added.
 */
export function GrowingPlant({
  size,
  steps,
  fruits,
  grewThisMonth,
  className = "",
}: {
  size: number;
  steps: number;
  fruits: number;
  grewThisMonth: boolean;
  className?: string;
}) {
  const s = Math.pow(Math.max(0, Math.min(1, size)), 0.7);
  const baseX = 130;
  const baseY = 172;
  const height = steps === 0 ? 0 : 26 + 118 * s;
  const topY = baseY - height;
  const sway = 6 + 10 * s;
  const stem = `M${baseX} ${baseY} C ${baseX - sway} ${baseY - height * 0.35}, ${baseX + sway} ${baseY - height * 0.7}, ${baseX} ${topY}`;
  const trunkW = 3 + 9 * s;
  // Point on the stem's curve at t (0 bottom - 1 top).
  const at = (t: number) => {
    const u = 1 - t;
    const p0 = [baseX, baseY], p1 = [baseX - sway, baseY - height * 0.35], p2 = [baseX + sway, baseY - height * 0.7], p3 = [baseX, topY];
    const c = (i: number) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
    return [c(0), c(1)] as const;
  };
  const crown = s > 0.3 ? 16 + 58 * ((s - 0.3) / 0.7) : 0;
  const leafSize = 10 + 8 * s;
  // One leaf per growth step, drawn up to 40; the crown stands in for the rest.
  const leafCount = Math.min(steps, 40);
  const leaves = Array.from({ length: leafCount }, (_, i) => {
    const r = rnd(i + 1);
    const side = i % 2 === 0 ? 1 : -1;
    if (crown > 0 && i >= 6) {
      // Leaves spread around the crown.
      const a = rnd(i + 7) * Math.PI * 2;
      const d = crown * (0.35 + 0.6 * rnd(i + 3));
      return { x: baseX + Math.cos(a) * d, y: topY + 6 + Math.sin(a) * d * 0.75, angle: (a * 180) / Math.PI + (r - 0.5) * 40 };
    }
    const t = 0.25 + 0.7 * ((i + 1) / Math.max(2, Math.min(leafCount, 6) + 1));
    const [x, y] = at(Math.min(0.98, t));
    return { x, y, angle: side > 0 ? -25 - r * 30 : 205 + r * 30 };
  });
  const fruitSpots = Array.from({ length: fruits }, (_, i) => {
    if (crown > 0) {
      const a = rnd(i + 31) * Math.PI * 2;
      const d = crown * (0.25 + 0.6 * rnd(i + 41));
      return { x: baseX + Math.cos(a) * d, y: topY + 14 + Math.abs(Math.sin(a)) * d * 0.6 };
    }
    const [x, y] = at(0.35 + 0.6 * ((i + 1) / (fruits + 1)));
    return { x: x + (i % 2 === 0 ? 9 : -9), y: y + 6 };
  });
  const branches =
    s > 0.25
      ? [0.55, 0.7, 0.82].map((t, i) => {
          const [x, y] = at(t);
          const dir = i % 2 === 0 ? 1 : -1;
          const len = crown * 0.8 + 8;
          return `M${x} ${y} q ${dir * len * 0.4} ${-len * 0.2} ${dir * len} ${-len * 0.55}`;
        })
      : [];

  return (
    <svg viewBox="0 0 260 220" className={`nps-scene ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id="nps-plant-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#5fae69" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#5fae69" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="nps-pot" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#d9895f" />
          <stop offset="100%" stopColor="#a85a3a" />
        </linearGradient>
      </defs>
      <circle cx="130" cy="110" r="105" fill="url(#nps-plant-glow)" />
      <g className="nps-twinkle" fill="#e3c173">
        <path d="M44 60 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" />
      </g>
      <g className="nps-twinkle nps-delay-2" fill="#e3c173">
        <path d="M214 84 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z" />
      </g>

      <ellipse cx="130" cy="212" rx="58" ry="6" fill="#000" opacity="0.25" />

      <g className="nps-plant-sway">
        {crown > 0 && (
          <g className="nps-crown-in">
            <circle cx={baseX - crown * 0.45} cy={topY + crown * 0.25} r={crown * 0.62} fill="#3f8a4c" />
            <circle cx={baseX + crown * 0.45} cy={topY + crown * 0.2} r={crown * 0.6} fill="#3f8a4c" />
            <circle cx={baseX} cy={topY - crown * 0.1} r={crown * 0.72} fill="#4f9a5a" />
          </g>
        )}
        {height > 0 && (
          <>
            <path d={stem} stroke="#7a5230" strokeWidth={trunkW} fill="none" strokeLinecap="round" className="nps-stem-grow" />
            {branches.map((d) => (
              <path key={d} d={d} stroke="#7a5230" strokeWidth={Math.max(2, trunkW * 0.45)} fill="none" strokeLinecap="round" />
            ))}
          </>
        )}
        {leaves.map((l, i) => (
          <Leaf key={i} x={l.x} y={l.y} angle={l.angle} size={leafSize} delay={i * 35} glow={grewThisMonth && i === leafCount - 1} />
        ))}
        {fruitSpots.map((f, i) => (
          <g key={`f${i}`} transform={`translate(${f.x} ${f.y})`}>
            <g className="nps-fruit" style={{ animationDelay: `${600 + i * 90}ms` }}>
              <path d="M0 -7 q2 -4 5 -5" stroke="#2f6a3a" strokeWidth="1.5" fill="none" />
              <circle r="6.5" fill="#f08a4b" stroke="#a8502a" strokeWidth="1.4" />
              <circle cx="-2" cy="-2.2" r="1.8" fill="#fff" opacity="0.55" />
            </g>
          </g>
        ))}
        {steps === 0 && (
          <g className="nps-bob">
            <ellipse cx={baseX} cy={baseY - 4} rx="7" ry="5" fill="#b07a45" stroke="#6b4422" strokeWidth="1.5" />
          </g>
        )}
      </g>

      {/* pot */}
      <path d="M92 172 h76 l-8 40 h-60z" fill="url(#nps-pot)" stroke="#6b3520" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="86" y="164" width="88" height="12" rx="4" fill="#c97a52" stroke="#6b3520" strokeWidth="2.5" />
      <ellipse cx="130" cy="168" rx="38" ry="3" fill="#4a2f1c" opacity="0.7" />
    </svg>
  );
}

/**
 * Growth tab: a money tree that gets fuller as `progress` (0-1) rises -
 * here, how far today's value is towards the projected corpus.
 */
export function MoneyTree({ progress, className = "" }: { progress: number; className?: string }) {
  const p = Math.max(0.25, Math.min(1, Math.sqrt(Math.max(0, progress))));
  const canopy = 0.55 + p * 0.45;
  return (
    <svg viewBox="0 0 240 200" className={`nps-scene ${className}`} aria-hidden="true">
      <g className="nps-spin-slow">
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x="198" y="8" width="4" height="10" rx="2" fill={GOLD} transform={`rotate(${i * 45} 200 38)`} />
        ))}
      </g>
      <circle cx="200" cy="38" r="14" fill={GOLD} stroke={GOLD_DARK} strokeWidth="2" />
      <g className="nps-drift">
        <path d="M30 40 q6 -12 18 -6 q8 -10 18 0 q10 0 8 10 h-44 q-6 -2 0 -4z" fill="#fff" opacity="0.18" />
      </g>
      <ellipse cx="120" cy="186" rx="80" ry="9" fill="#000" opacity="0.22" />
      <path d="M40 184 q80 -18 160 0" fill="#3f7f4a" opacity="0.5" />
      {/* trunk */}
      <path d="M112 184 C114 150 110 128 104 112 M128 184 C126 150 130 128 138 110 M120 150 C120 130 120 116 120 104" stroke="#8a5a34" strokeWidth="10" fill="none" strokeLinecap="round" />
      <g className="nps-sway-tree">
        <g style={{ transform: `scale(${canopy})`, transformOrigin: "120px 110px", transition: "transform 0.8s cubic-bezier(.2,.7,.2,1)" }}>
          <circle cx="86" cy="92" r="34" fill="#4f9a5a" stroke="#2f6a3a" strokeWidth="3" />
          <circle cx="154" cy="92" r="34" fill="#4f9a5a" stroke="#2f6a3a" strokeWidth="3" />
          <circle cx="120" cy="66" r="42" fill="#5fae69" stroke="#2f6a3a" strokeWidth="3" />
          <circle cx="120" cy="104" r="30" fill="#5fae69" />
          <circle cx="104" cy="56" r="10" fill="#fff" opacity="0.15" />
          <Coin x={92} y={84} r={8} className="nps-bob" />
          <Coin x={148} y={80} r={8} className="nps-bob nps-delay-1" />
          {p > 0.4 && <Coin x={122} y={52} r={8} className="nps-bob nps-delay-2" />}
          {p > 0.6 && <Coin x={110} y={104} r={7} className="nps-bob nps-delay-1" />}
          {p > 0.8 && <Coin x={162} y={104} r={7} className="nps-bob" />}
        </g>
      </g>
      <Coin x={150} y={170} r={7} className="nps-leaf-fall" />
    </svg>
  );
}

/**
 * Planner: two jars - cash you take now and money that buys the pension -
 * filled to the split being planned. Levels move with a CSS transition.
 */
export function JarsScene({ cashPct, pensionPct, className = "" }: { cashPct: number; pensionPct: number; className?: string }) {
  const jar = (x: number, pct: number, color: string, dark: string, id: string, label: string) => {
    const top = 46;
    const bottom = 172;
    const level = bottom - ((bottom - top) * Math.max(0, Math.min(100, pct))) / 100;
    return (
      <g>
        <clipPath id={id}>
          <path d={`M${x + 8} 46 h64 q10 0 10 12 v102 q0 14 -14 14 h-56 q-14 0 -14 -14 v-102 q0 -12 10 -12z`} />
        </clipPath>
        <g clipPath={`url(#${id})`}>
          <rect x={x - 10} y={0} width={110} height={200} fill="#fff" opacity="0.05" />
          <g className="nps-level" style={{ transform: `translateY(${level}px)` }}>
            <path className="nps-wave" d={`M${x - 60} 0 q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 v200 h-210z`} fill={color} />
            <circle className="nps-bubble" cx={x + 30} cy={40} r="3" fill="#fff" opacity="0.5" />
            <circle className="nps-bubble nps-delay-2" cx={x + 52} cy={60} r="2" fill="#fff" opacity="0.5" />
          </g>
        </g>
        <path d={`M${x + 8} 46 h64 q10 0 10 12 v102 q0 14 -14 14 h-56 q-14 0 -14 -14 v-102 q0 -12 10 -12z`} fill="none" stroke={dark} strokeWidth="3" />
        <rect x={x + 4} y={34} width={72} height={14} rx="5" fill={dark} />
        <path d={`M${x + 16} 64 v70`} stroke="#fff" strokeOpacity="0.25" strokeWidth="5" strokeLinecap="round" />
        <text x={x + 40} y={196} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
          {label}
        </text>
      </g>
    );
  };
  return (
    <svg viewBox="0 0 260 205" className={`nps-scene ${className}`} aria-hidden="true">
      {jar(22, cashPct, "#e3c173", "#a07a2c", "nps-jar-a", "Cash now")}
      {jar(158, pensionPct, "#5fae69", "#2f6a3a", "nps-jar-b", "Pension")}
      <Coin x={130} y={40} r={10} className="nps-hop" />
      <path d="M118 96 h24 m-8 -8 l8 8 -8 8" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export type RuleIconName = "cake" | "hourglass" | "house" | "wallet" | "receipt" | "umbrella";

/** Small animated badges for the rule cards. */
export function RuleIcon({ name }: { name: RuleIconName }) {
  return (
    <svg viewBox="0 0 48 48" className="nps-rule-icon h-11 w-11 shrink-0" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill={GOLD} fillOpacity="0.12" stroke={GOLD} strokeOpacity="0.35" />
      {name === "cake" && (
        <g>
          <rect x="12" y="24" width="24" height="13" rx="3" fill="#f6c2b4" stroke={INK} strokeWidth="1.8" />
          <path d="M12 29 q4 3 8 0 t8 0 t8 0" stroke="#fff" strokeWidth="2" fill="none" />
          <rect x="18" y="16" width="3" height="8" fill="#6cc27a" />
          <rect x="27" y="16" width="3" height="8" fill="#6cc27a" />
          <path className="nps-flame" d="M19.5 10 q3 3 0 5 q-3 -2 0 -5z M28.5 10 q3 3 0 5 q-3 -2 0 -5z" fill="#f59e0b" />
        </g>
      )}
      {name === "hourglass" && (
        <g className="nps-flip">
          <path d="M15 10 h18 M15 38 h18 M17 10 q0 10 7 14 q-7 4 -7 14 M31 10 q0 10 -7 14 q7 4 7 14" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M19 14 h10 q-1 6 -5 8 q-4 -2 -5 -8z M18 36 q2 -6 6 -7 q4 1 6 7z" fill={GOLD} />
        </g>
      )}
      {name === "house" && (
        <g>
          <path className="nps-smoke" d="M31 12 q3 -3 0 -6" stroke="#a3a39e" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="29" y="12" width="4" height="8" fill="#8a5a34" />
          <path d="M10 24 L24 12 L38 24" stroke={INK} strokeWidth="2" fill="#e08b7c" strokeLinejoin="round" />
          <rect x="14" y="23" width="20" height="14" fill="#f3e6c8" stroke={INK} strokeWidth="1.8" />
          <rect x="21" y="28" width="6" height="9" fill="#8a5a34" />
        </g>
      )}
      {name === "wallet" && (
        <g>
          <g className="nps-hop">
            <circle cx="27" cy="15" r="5" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1.5" />
          </g>
          <rect x="11" y="18" width="26" height="18" rx="4" fill="#5fae69" stroke={INK} strokeWidth="1.8" />
          <rect x="27" y="24" width="10" height="7" rx="2" fill="#4f9a5a" stroke={INK} strokeWidth="1.5" />
        </g>
      )}
      {name === "receipt" && (
        <g className="nps-wobble">
          <path d="M15 10 h18 v28 l-3 -2 -3 2 -3 -2 -3 2 -3 -2 -3 2z" fill="#f3e6c8" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M19 17 h10 M19 22 h10 M19 27 h6" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          <text x="30" y="33" fontSize="8" fontWeight="700" fill="#c0392b">%</text>
        </g>
      )}
      {name === "umbrella" && (
        <g className="nps-sway">
          <path d="M10 24 q14 -16 28 0 q-3.5 -3 -7 0 q-3.5 -3 -7 0 q-3.5 -3 -7 0 q-3.5 -3 -7 0z" fill="#e3c173" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M24 24 v11 q0 4 -4 3" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
