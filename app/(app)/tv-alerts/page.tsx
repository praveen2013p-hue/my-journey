import { headers } from "next/headers";
import { PageHeader } from "@/components/PageHeader";
import { TvAlertsInbox } from "@/components/tv-alerts/TvAlertsInbox";
import { isEmailAllowed } from "@/lib/auth/allowed-emails";
import { loadForSession } from "@/lib/auth/dal";
import { listTvInboxAlerts } from "@/lib/db/alerts";
import { toTvInboxItem } from "@/lib/tv-inbox";

export default async function TvAlertsPage() {
  const [session, rows] = await loadForSession(() => listTvInboxAlerts(100));
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const webhookBase = host ? `${proto}://${host}/api/webhooks/tradingview` : "/api/webhooks/tradingview";

  return (
    <>
      <PageHeader
        title="TV Alerts"
        subtitle="Every alert you set in TradingView lands here the moment it fires · tap the chart icon to see the chart"
      />
      <TvAlertsInbox
        initialItems={rows.map(toTvInboxItem)}
        webhookBase={webhookBase}
        isOwner={isEmailAllowed(session.email)}
      />
    </>
  );
}
