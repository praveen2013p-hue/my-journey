import type { MetadataRoute } from "next";

/** Makes the app installable on a phone home screen (direct ask: PWA, no new dependency - next/og generates the icons below, nothing hand-drawn or uploaded). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Journey",
    short_name: "My Journey",
    description: "Private swing-trading, net worth, and life-planning workspace.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#16171a",
    theme_color: "#16171a",
    icons: [
      { src: "/api/pwa-icon-192", sizes: "192x192", type: "image/png" },
      { src: "/api/pwa-icon-512", sizes: "512x512", type: "image/png" },
      { src: "/api/pwa-icon-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
