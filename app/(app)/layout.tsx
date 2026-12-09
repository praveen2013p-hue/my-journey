import { LabelsProvider } from "@/components/LabelsProvider";
import { Sidebar } from "@/components/Sidebar";
import { SyncThemeFromSettings } from "@/components/SyncThemeFromSettings";
import { verifySession } from "@/lib/auth/dal";
import { getAppSettings, getUserSettings, resolveNavLayout } from "@/lib/db/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession();
  const [appSettings, userSettings] = await Promise.all([getAppSettings(), getUserSettings(session.userId)]);

  const navLayout = resolveNavLayout(userSettings);

  return (
    <LabelsProvider labels={navLayout.labels ?? {}}>
      <div className="flex min-h-screen w-full flex-col md:flex-row">
        <SyncThemeFromSettings theme={userSettings.theme} />
        <Sidebar siteName={appSettings.site_name} email={session.email} navLayout={navLayout} />
        <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-x-clip overflow-y-clip p-4 md:p-7">{children}</div>
      </div>
    </LabelsProvider>
  );
}
