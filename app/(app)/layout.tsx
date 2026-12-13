import "@/components/inspiration/inspiration.css";
import { WelcomeQuote } from "@/components/inspiration/WelcomeQuote";
import { LabelsProvider } from "@/components/LabelsProvider";
import { PullToRefresh } from "@/components/mobile/PullToRefresh";
import { Sidebar } from "@/components/Sidebar";
import { DialogManager } from "@/components/DialogManager";
import { ChartViewer } from "@/components/chart/ChartViewer";
import { StockChartHost } from "@/components/chart/StockChart";
import { Toaster } from "@/components/Toaster";
import { IdlePrivacy } from "@/components/IdlePrivacy";
import { SyncThemeFromSettings } from "@/components/SyncThemeFromSettings";
import { cookies } from "next/headers";
import { loadForSession } from "@/lib/auth/dal";
import { greetingNameForEmail } from "@/lib/auth/login-credentials";
import { listActiveQuotes } from "@/lib/db/quotes";
import { istClockNow, WELCOME_COOKIE, welcomeOpenStateNow, wordsForDate } from "@/lib/inspiration/daily";
import { QUOTE_SEED } from "@/lib/quotes-seed";
import { resolveLook } from "@/lib/looks";
import { getAppSettings, getUserSettings, resolveNavLayout } from "@/lib/db/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [session, [appSettings, userSettings, quoteRows, cookieStore]] = await loadForSession((me) =>
    Promise.all([getAppSettings(), getUserSettings(me.userId), listActiveQuotes().catch(() => []), cookies()]),
  );
  // Same quote list as the login page and Settings -> Quotes; the built-in
  // starter set only if that list is empty.
  const quotes = (quoteRows.length > 0 ? quoteRows : QUOTE_SEED).map((q) => ({ text: q.text, author: q.author }));
  // Decided here, not after hydration, so the popup is in the first HTML and
  // the sidebar never shows before it (see WELCOME_COOKIE).
  const welcome = cookieStore.get(WELCOME_COOKIE)?.value === "1" ? welcomeOpenStateNow(quotes.length) : null;
  const todaysWords = wordsForDate(istClockNow().dateKey).map((w) => w.word);

  const navLayout = resolveNavLayout(userSettings);

  return (
    <LabelsProvider labels={navLayout.labels ?? {}}>
      <a href="#main" className="mj-skip-link">
        Skip to content
      </a>
      <div className="flex min-h-screen w-full flex-col md:flex-row">
        <SyncThemeFromSettings look={resolveLook(navLayout.look, userSettings.theme)} />
        <WelcomeQuote initial={welcome} quotes={quotes} name={greetingNameForEmail(session.email)} todaysWords={todaysWords} />
        <Sidebar siteName={appSettings.site_name} email={session.email} navLayout={navLayout} />
        <PullToRefresh />
        {/* Bottom padding on phones keeps the last card clear of the dock. */}
        <main
          id="main"
          tabIndex={-1}
          className="mj-app-content flex min-w-0 flex-1 flex-col gap-5 overflow-x-clip overflow-y-clip p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none md:p-7"
        >
          {children}
        </main>
      </div>
      <ChartViewer layoutId={navLayout.tvLayout ?? null} />
      <StockChartHost />
      <DialogManager />
      <Toaster />
      <IdlePrivacy />
    </LabelsProvider>
  );
}
