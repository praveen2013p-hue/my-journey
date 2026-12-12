/**
 * Net Worth hero cartoon (DECISIONS.md, "Net Worth redesign"): a small
 * night-time city where every kind of savings is one building. Taller
 * building = bigger share of the family's net worth; lit windows = how much
 * of it is market growth rather than money put in. Inline SVG animated by
 * CSS (net-worth.css), no library; carries only percentages, so privacy
 * mode has nothing to hide. Motion runs only with
 * prefers-reduced-motion: no-preference.
 */

export interface CityBuilding {
  key: string;
  color: string;
  emoji: string;
  /** 0-100 share of net worth */
  sharePct: number;
  /** 0-1: share of the value that is market growth */
  litShare: number;
}

function rnd(i: number): number {
  const x = Math.sin(i * 12.9898 + 3.71) * 43758.5453;
  return x - Math.floor(x);
}

export function MoneyCity({ buildings, glow }: { buildings: CityBuilding[]; glow: number }) {
  const n = Math.max(1, buildings.length);
  const ground = 196;
  const left = 22;
  const span = 256;
  const gap = n > 4 ? 8 : 12;
  const w = Math.min(64, (span - gap * (n - 1)) / n);
  const used = w * n + gap * (n - 1);
  const x0 = left + (span - used) / 2;
  const maxShare = Math.max(...buildings.map((b) => b.sharePct), 1);
  const sun = Math.max(0, Math.min(1, glow));

  return (
    <svg viewBox="0 0 300 230" className="nw-scene" aria-hidden="true">
      <defs>
        <linearGradient id="nw-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--art-sky-top, #1b2540)" />
          <stop offset="100%" stopColor="var(--art-sky-bottom, #3a3552)" />
        </linearGradient>
        <radialGradient id="nw-moon" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#ffe7a6" />
          <stop offset="100%" stopColor="#e3c173" />
        </radialGradient>
        <radialGradient id="nw-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="rgb(227 193 115 / 0.45)" />
          <stop offset="100%" stopColor="rgb(227 193 115 / 0)" />
        </radialGradient>
        <clipPath id="nw-clip">
          <rect x="0" y="0" width="300" height="230" rx="18" />
        </clipPath>
      </defs>
      <g clipPath="url(#nw-clip)">
        <rect width="300" height="230" fill="url(#nw-sky)" />
        {Array.from({ length: 16 }, (_, i) => (
          <circle
            key={i}
            cx={10 + rnd(i) * 280}
            cy={8 + rnd(i + 40) * 70}
            r={0.7 + rnd(i + 9) * 1.1}
            fill="#fff"
            className="nps-twinkle"
            style={{ animationDelay: `${(rnd(i + 3) * 2.4).toFixed(2)}s` }}
          />
        ))}
        {/* Moon: glows brighter the better the yearly return */}
        <g transform="translate(248 40)">
          <circle r={24 + 10 * sun} fill="url(#nw-halo)" className="mf-pulse" />
          <circle r="15" fill="url(#nw-moon)" />
          <circle cx="-4" cy="-3" r="2.2" fill="#d9b25e" opacity="0.6" />
          <circle cx="5" cy="4" r="1.6" fill="#d9b25e" opacity="0.6" />
        </g>
        <g className="nps-drift" opacity="0.5">
          <ellipse cx="40" cy="58" rx="22" ry="6" fill="#56607e" />
          <ellipse cx="52" cy="54" rx="12" ry="6" fill="#56607e" />
        </g>

        {/* Far skyline silhouette */}
        <path
          d="M0 196 V160 h14 v-12 h10 v20 h12 v-30 h16 v34 h10 v-18 h14 v26 h12 v-40 h8 v40 h18 v-22 h12 v14 h16 v-28 h10 v32 h14 v-16 h18 v-26 h12 v42 h16 v-20 h12 v16 h12 v-34 h10 v38 h12 V196 Z"
          fill="#2a2d45"
          opacity="0.9"
        />

        {buildings.map((b, i) => {
          const h = 34 + 116 * Math.sqrt(b.sharePct / maxShare);
          const x = x0 + i * (w + gap);
          const y = ground - h;
          const cols = Math.max(2, Math.floor((w - 8) / 9));
          const rows = Math.max(1, Math.floor((h - 22) / 11));
          const total = cols * rows;
          const lit = Math.round(total * Math.max(0, Math.min(1, b.litShare)));
          const order = Array.from({ length: total }, (_, k) => k).sort((a, c) => rnd(a + i * 31) - rnd(c + i * 31));
          const litSet = new Set(order.slice(0, lit));
          const ww = (w - 8 - (cols - 1) * 3) / cols;
          return (
            <g key={b.key} className="nw-rise" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
              <rect x={x} y={y} width={w} height={h} rx="3" fill={b.color} />
              <rect x={x} y={y} width={w} height={h} rx="3" fill="url(#nw-sky)" opacity="0.38" />
              <rect x={x + w - 6} y={y} width="6" height={h} fill="#000" opacity="0.18" />
              <rect x={x - 2} y={y - 4} width={w + 4} height="5" rx="2" fill={b.color} />
              {Array.from({ length: total }, (_, k) => {
                const c = k % cols;
                const r = Math.floor(k / cols);
                const on = litSet.has(k);
                return (
                  <rect
                    key={k}
                    x={x + 4 + c * (ww + 3)}
                    y={y + 12 + r * 11}
                    width={ww}
                    height="6"
                    rx="1"
                    fill={on ? "#ffe39a" : "#141a2c"}
                    opacity={on ? 0.95 : 0.55}
                    className={on && rnd(k + i * 7) > 0.8 ? "nw-window" : undefined}
                    style={on ? { animationDelay: `${(rnd(k + i) * 3).toFixed(2)}s` } : undefined}
                  />
                );
              })}
              <text x={x + w / 2} y={y - 22} textAnchor="middle" fontSize="13">
                {b.emoji}
              </text>
              <text x={x + w / 2} y={y - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="#f4e7c3">
                {b.sharePct.toFixed(0)}%
              </text>
            </g>
          );
        })}

        <rect x="0" y={ground} width="300" height={230 - ground} fill="var(--art-ground, #20243a)" />
        <path d={`M0 ${ground + 14} H300`} stroke="#e3c173" strokeWidth="2" strokeDasharray="10 8" opacity="0.5" className="nw-road" />
      </g>
    </svg>
  );
}
