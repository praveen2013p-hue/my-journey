import type { MetadataRoute } from "next";
import { cookies } from "next/headers";
import { LOOK_COOKIE, THEME_COOKIE, lookInfo, resolveLook } from "@/lib/looks";

/** Makes the app installable on a phone home screen (direct ask: PWA, no new dependency - next/og generates the icons below, nothing hand-drawn or uploaded). */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // The browser fetches this with the site's cookies, so the splash screen and
  // title bar colour of the installed app follow the chosen look (Forest, Sunrise...).
  const jar = await cookies();
  const color = lookInfo(resolveLook(jar.get(LOOK_COOKIE)?.value, jar.get(THEME_COOKIE)?.value)).themeColor;
  return {
    id: "/dashboard",
    scope: "/",
    categories: ["finance", "productivity"],
    display_override: ["standalone", "minimal-ui"],
    // Opening the app from the icon reuses the window that is already open.
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    name: "My Journey",
    short_name: "My Journey",
    description: "Private swing-trading, net worth, and life-planning workspace.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: color,
    theme_color: color,
    // Long-press the home-screen icon (Android, desktop) to jump straight in.
    shortcuts: [
      { name: "Dashboard", short_name: "Dashboard", url: "/dashboard", icons: [{ src: "/api/pwa-icon-192", sizes: "192x192" }] },
      { name: "Net Worth", short_name: "Net Worth", url: "/net-worth", icons: [{ src: "/api/pwa-icon-192", sizes: "192x192" }] },
      { name: "Watchlist", short_name: "Watchlist", url: "/watchlist", icons: [{ src: "/api/pwa-icon-192", sizes: "192x192" }] },
      { name: "India market", short_name: "India", url: "/in-market-business", icons: [{ src: "/api/pwa-icon-192", sizes: "192x192" }] },
      { name: "Personal Space", short_name: "Personal", url: "/personal-space", icons: [{ src: "/api/pwa-icon-192", sizes: "192x192" }] },
      { name: "Family Vault", short_name: "Vault", url: "/vault", icons: [{ src: "/api/pwa-icon-192", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/api/pwa-icon-192", sizes: "192x192", type: "image/png" },
      { src: "/api/pwa-icon-512", sizes: "512x512", type: "image/png" },
      { src: "/api/pwa-icon-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
