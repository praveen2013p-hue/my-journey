import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/* Security headers (security pass, Dec 2026). The CSP follows Next's own
 * "without nonces" recipe: Next's hydration scripts are inline, so
 * 'unsafe-inline' stays for scripts, but no other site can load scripts,
 * frame this app, or receive form posts. connect-src lists the two book
 * cover lookups the Library makes from the browser
 * (lib/personal-space/covers.ts); img-src allows any https image because
 * a cover can be any pasted image URL. */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://openlibrary.org https://www.googleapis.com${isDev ? " ws:" : ""}`,
  // The in-site chart viewer (components/chart/ChartViewer.tsx) embeds
  // TradingView's free chart widget in an iframe - only framing is allowed,
  // no TradingView script runs in this page.
  "frame-src https://s.tradingview.com https://www.tradingview-widget.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Search engines must never list a private app.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Loaded from node_modules at runtime instead of bundled: exceljs's zip
  // reader (unzipper, pinned to a patched version in package.json
  // "overrides") has a lazy optional require of the AWS SDK that the
  // bundler would otherwise try to resolve. We only ever write .xlsx files.
  serverExternalPackages: ["exceljs"],
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // Breakouts, Pullbacks and Alert Rules were removed (Dec 2026). Old
  // bookmarks and installed home-screen shortcuts land on the closest page.
  async redirects() {
    return [
      { source: "/breakouts", destination: "/sectors", permanent: false },
      { source: "/pullbacks", destination: "/sectors", permanent: false },
      { source: "/alert-rules", destination: "/watchlist", permanent: false },
    ];
  },
  /* Cache Components (Next 16's new default caching model) is turned off on
   * purpose: this app is a private, always-dynamic dashboard (live prices,
   * per-user auth, per-user data) where the old "nothing is cached unless you
   * opt in" model is simpler and safer. See DECISIONS.md. */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
