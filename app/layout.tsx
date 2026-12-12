import type { Metadata, Viewport } from "next";
import { Inter, Cormorant_Garamond } from "next/font/google";
import { cookies } from "next/headers";
import { PrivacyMask } from "@/components/PrivacyMask";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { LOOK_COOKIE, THEME_COOKIE, lookInfo, resolveLook } from "@/lib/looks";
import { PRIVACY_COOKIE } from "@/lib/privacy";
import "./globals.css";
import "./looks.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: "My Journey",
  description: "Private swing-trading workspace for Praveen and his wife.",
};

export async function generateViewport(): Promise<Viewport> {
  const cookieStore = await cookies();
  const look = resolveLook(cookieStore.get(LOOK_COOKIE)?.value, cookieStore.get(THEME_COOKIE)?.value);
  return {
    themeColor: lookInfo(look).themeColor,
    // Lets the phone layout reach under the notch / home bar; the top bar,
    // drawer and dock pad themselves with env(safe-area-inset-*).
    viewportFit: "cover",
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Fast, non-authoritative theme guess from the cookie the toggle sets
  // client-side, so there's no flash on reload. The (app) layout syncs this
  // against the signed-in user's saved preference once it has a session.
  const cookieStore = await cookies();
  // The full look (lib/looks.ts) rides along the same way.
  const look = resolveLook(cookieStore.get(LOOK_COOKIE)?.value, cookieStore.get(THEME_COOKIE)?.value);
  const theme = lookInfo(look).mode;
  // Privacy mode (hide amounts) is remembered per browser in a cookie, so the
  // server can mark the page before anything paints. Off unless chosen.
  const privacy = cookieStore.get(PRIVACY_COOKIE)?.value === "on" ? "on" : "off";

  return (
    <html
      lang="en"
      data-theme={theme}
      data-look={look}
      data-privacy={privacy}
      className={`${inter.variable} ${cormorant.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        <PrivacyMask />
        {children}
      </body>
    </html>
  );
}
