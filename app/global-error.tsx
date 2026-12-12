"use client";

import { useEffect, useState } from "react";

/*
 * Last-resort screen when even the outer layout fails. It renders its own
 * document (no global CSS), so it carries a tiny palette per look, read
 * from the same mj_look cookie the site uses.
 */
const PALETTES: Record<string, { bg: string; panel: string; text: string; muted: string; accent: string; onAccent: string }> = {
  forest: { bg: "#0b1712", panel: "#11211a", text: "#edf4ea", muted: "#a3b9a8", accent: "#d9b45a", onAccent: "#0b1712" },
  sunrise: { bg: "#fff6ec", panel: "#fffdf9", text: "#2c1d13", muted: "#6e5545", accent: "#9e5212", onAccent: "#fffdf9" },
  moonlit: { bg: "#0c1022", panel: "#151b33", text: "#eceaf6", muted: "#a6aac6", accent: "#e6cd8a", onAccent: "#0c1022" },
  "classic-light": { bg: "#faf8f3", panel: "#ffffff", text: "#1e1f22", muted: "#5f5f5a", accent: "#7d6219", onAccent: "#ffffff" },
  "classic-dark": { bg: "#16171a", panel: "#1e2024", text: "#e8e6e1", muted: "#a3a39e", accent: "#c9a24a", onAccent: "#16171a" },
};

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const [look, setLook] = useState("classic-dark");
  useEffect(() => {
    console.error(error);
    const m = document.cookie.match(/(?:^|;\s*)mj_look=([^;]+)/);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (m && PALETTES[decodeURIComponent(m[1])]) setLook(decodeURIComponent(m[1]));
  }, [error]);
  const p = PALETTES[look];
  const btn = { minHeight: 44, padding: "0 20px", borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" } as const;

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: p.bg, color: p.text, fontFamily: "system-ui, sans-serif" }}>
        <title>My Journey - something went wrong</title>
        <main role="alert" style={{ maxWidth: 420, margin: 16, padding: "40px 24px", textAlign: "center", background: p.panel, borderRadius: 16 }}>
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: 26, margin: "0 0 8px" }}>The app hit a snag</h1>
          <p style={{ color: p.muted, fontSize: 15, margin: "0 0 20px" }}>Nothing was changed or lost. Try again, or reload the page.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => retry()} style={{ ...btn, border: "none", background: p.accent, color: p.onAccent }}>
              Try again
            </button>
            <button type="button" onClick={() => window.location.reload()} style={{ ...btn, border: `1px solid ${p.muted}`, background: "transparent", color: p.text }}>
              Reload
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
