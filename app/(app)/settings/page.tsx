import { Suspense, type ReactNode } from "react";
import { QuotesManager } from "@/components/settings/QuotesManager";
import { RenamePanel } from "@/components/settings/RenamePanel";
import { StrategyTagsManager } from "@/components/settings/StrategyTagsManager";
import { SystemStatus } from "@/components/settings/SystemStatus";
import { UnresolvedSectorSymbols } from "@/components/settings/UnresolvedSectorSymbols";
import { DataFreshnessStrip } from "@/components/DataFreshnessStrip";
import { PageHeader } from "@/components/PageHeader";
import { ActiveSessions } from "@/components/settings/ActiveSessions";
import { TwoStepLogin } from "@/components/settings/TwoStepLogin";
import { ChangePassword } from "@/components/settings/ChangePassword";
import { RefreshIcon, SectorsIcon, SettingsIcon, TradingIcon, VaultIcon } from "@/components/icons";
import { deviceLabel } from "@/lib/auth/device-label";
import { getTwoStepStatus } from "@/lib/auth/two-step";
import { getPasswordChangedAt, isLoginSecurityAvailable, listAuthSessions } from "@/lib/db/auth-security";
import { KEEP_DAYS as BACKUP_KEEP_DAYS, listBackupLog, listStoredBackups } from "@/lib/backup/run";
import { isBackupStoreConfigured } from "@/lib/backup/store";
import { getVaultEncryptionStatus } from "@/lib/vault/encrypt-existing";
import { verifySession } from "@/lib/auth/dal";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getAlertHealth } from "@/lib/alert-health";
import { getConstituentCounts } from "@/lib/db/sector-constituents";
import { listAllQuotes } from "@/lib/db/quotes";
import { getZerodhaSession } from "@/lib/db/provider-session";
import { listSectorMap, seedSectorMapIfEmpty } from "@/lib/db/sector-map";
import { getAppSettings, getUserSettings, resolveNavLayout } from "@/lib/db/settings";
import { listStrategyTags } from "@/lib/db/strategy-tags";
import { listUnmappedSymbols } from "@/lib/db/symbol-map";
import { getFreshnessData } from "@/lib/freshness-data";
import { formatIst } from "@/lib/format-ist";
import { SECTOR_MAP_SEED } from "@/lib/sector-map-seed";
import { buildKiteLoginUrl } from "@/lib/zerodha/auth";

interface BackfillResult {
  ok: boolean;
  market?: string;
  sectorsStored?: number;
  weeksStored?: number;
  sectorsUnresolved?: number;
  sectorsNoData?: number;
}

/** Parses the `?backfill=` summary the admin route redirects back with - "error" or "MARKET:sectorsStored:weeksStored:sectorsUnresolved:sectorsNoData". */
function parseBackfillResult(raw: string | undefined): BackfillResult | null {
  if (!raw) return null;
  if (raw === "error") return { ok: false };
  const [market, sectorsStored, weeksStored, sectorsUnresolved, sectorsNoData] = raw.split(":");
  return {
    ok: true,
    market,
    sectorsStored: Number(sectorsStored),
    weeksStored: Number(weeksStored),
    sectorsUnresolved: Number(sectorsUnresolved),
    sectorsNoData: Number(sectorsNoData),
  };
}

interface StockImportResult {
  ok: boolean;
  sectorsPopulated?: number;
  stocksImported?: number;
  stocksParsed?: number;
  unmapped?: number;
}

/** Parses the `?stockImport=` summary the admin route redirects back with - "error" or "sectorsPopulated:stocksImported:stocksParsed:unmapped". */
function parseStockImportResult(raw: string | undefined): StockImportResult | null {
  if (!raw) return null;
  if (raw === "error") return { ok: false };
  const [sectorsPopulated, stocksImported, stocksParsed, unmapped] = raw.split(":");
  return {
    ok: true,
    sectorsPopulated: Number(sectorsPopulated),
    stocksImported: Number(stocksImported),
    stocksParsed: Number(stocksParsed),
    unmapped: Number(unmapped),
  };
}

const CATEGORIES = [
  { id: "general", label: "General", icon: SettingsIcon },
  { id: "security", label: "Security", icon: VaultIcon },
  { id: "market-data", label: "Market Data", icon: SectorsIcon },
  { id: "trading", label: "Trading", icon: TradingIcon },
  { id: "maintenance", label: "Maintenance", icon: RefreshIcon },
] as const;

/**
 * One grouped card per category - a prominent icon+title+description header
 * above a single rounded card whose sub-sections are divided by hairline
 * borders (`divide-y`), rather than each sub-section being its own
 * identically-styled box. DECISIONS.md has the full taxonomy rationale.
 */
function CategorySection({
  id,
  title,
  description,
  icon: CategoryIcon,
  children,
}: {
  id: string;
  title: string;
  description: string;
  icon: (props: { width?: number; height?: number }) => ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28">
      <div className="mb-3 flex items-center gap-3 px-1">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold-border bg-gold-wash text-gold-light">
          <CategoryIcon width={18} height={18} />
        </span>
        <div>
          <h2 className="text-base font-semibold text-text">{title}</h2>
          <p className="text-xs text-muted">{description}</p>
        </div>
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel shadow-sm">
        {children}
      </div>
    </section>
  );
}

/** One row inside a `CategorySection`'s card - the sub-section unit every setting lives in. */
function SettingRow({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="p-5">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-sm font-semibold text-text">{title}</h3>
        {badge}
      </div>
      {children}
    </div>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    zerodha?: string;
    backfill?: string;
    resolve?: string;
    q?: string;
    stockImport?: string;
    recoveryCodesLeft?: string;
    backup?: string;
    vaultEnc?: string;
  }>;
}) {
  const session = await verifySession();
  const sp = await searchParams;
  await seedSectorMapIfEmpty(SECTOR_MAP_SEED);
  const [
    freshness,
    appSettings,
    health,
    unmapped,
    indiaSectors,
    constituentCounts,
    quotes,
    strategyTags,
    zerodhaSession,
    userSettings,
    securityAvailable,
    twoStep,
    authSessions,
    backupLog,
    storedBackups,
    vaultEnc,
    passwordChangedAt,
  ] = await Promise.all([
      getFreshnessData(),
      getAppSettings(),
      getAlertHealth(),
      listUnmappedSymbols(),
      listSectorMap("IN").then((rows) => rows.filter((r) => r.kind === "sector")),
      getConstituentCounts("IN"),
      listAllQuotes(),
      listStrategyTags(session.userId),
      getZerodhaSession(),
      getUserSettings(session.userId),
      isLoginSecurityAvailable(),
      getTwoStepStatus(session.email),
      listAuthSessions(session.email),
      listBackupLog(7).catch(() => []),
      isBackupStoreConfigured() ? listStoredBackups().catch(() => []) : Promise.resolve([]),
      getVaultEncryptionStatus().catch(() => null),
      getPasswordChangedAt(session.email),
    ]);
  const vaultPlainCount = vaultEnc ? vaultEnc.plainItemFields + vaultEnc.plainContactFields + vaultEnc.plainDocuments : 0;
  const vaultEncResult = sp.vaultEnc?.startsWith("ok:") ? sp.vaultEnc.split(":").map(Number) : null;
  const backupStorageReady = isBackupStoreConfigured() && (process.env.NODE_ENV !== "production" || Boolean(process.env.CRON_SECRET));
  const sessionViews = authSessions.map((s) => ({
    id: s.id,
    device: deviceLabel(s.user_agent),
    ip: s.ip,
    createdAt: s.created_at,
    lastSeenAt: s.last_seen_at,
    current: s.id === session.sessionId,
    usedTwoStep: s.used_two_step,
  }));
  const recoveryCodesLeftAfterLogin = sp.recoveryCodesLeft !== undefined ? Number(sp.recoveryCodesLeft) : null;

  const kiteConfigured = Boolean(process.env.KITE_API_KEY && process.env.KITE_API_SECRET);
  const isOwner = isOwnerEmail(session.email);
  const backfillResult = parseBackfillResult(sp.backfill);
  const stockImportResult = parseStockImportResult(sp.stockImport);
  const sectorsWithStocks = indiaSectors.filter((s) => constituentCounts[s.display_name]).length;

  return (
    <>
      <DataFreshnessStrip {...freshness} />
      <PageHeader title="Settings" subtitle="Everything that controls how My Journey looks and behaves" />

      <SystemStatus
        items={[
          {
            label: "TradingView alerts",
            value: health.missingThisWeek ? "No alerts this week" : `${health.acceptedThisWeek} this week`,
            detail: `Last: ${formatIst(health.lastAlertAt)}`,
            tone: health.missingThisWeek ? "bad" : health.rejectedThisWeek > 0 ? "warn" : "ok",
            href: "#trading",
          },
          {
            label: "India prices",
            value: zerodhaSession ? "Zerodha live" : kiteConfigured ? "Zerodha not connected" : "Yahoo / mock",
            detail: zerodhaSession ? `Token until ${formatIst(zerodhaSession.expiresAt)}` : "Reconnect daily for live Kite prices",
            tone: zerodhaSession || !kiteConfigured ? "ok" : "warn",
            href: "#market-data",
          },
          {
            label: "Symbol mapping",
            value: unmapped.length === 0 ? "All mapped" : `${unmapped.length} unmapped`,
            detail: "Tickers without a price source",
            tone: unmapped.length === 0 ? "ok" : "warn",
            href: "#market-data",
          },
          {
            label: "Sector stocks",
            value: `${sectorsWithStocks}/${indiaSectors.length} sectors`,
            detail: "India sectors with a constituent list",
            tone: sectorsWithStocks === indiaSectors.length ? "ok" : "warn",
            href: "#market-data",
          },
        ]}
      />

      <nav
        aria-label="Settings categories"
        className="sticky top-0 z-10 -mx-1 flex gap-1.5 overflow-x-auto border-b border-border bg-bg/95 px-1 py-2.5 backdrop-blur-sm"
      >
        {CATEGORIES.map(({ id, label, icon: CatIcon }) => (
          <a
            key={id}
            href={`#${id}`}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-border-strong bg-panel-alt px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-gold-border hover:text-gold-light"
          >
            <CatIcon width={13} height={13} />
            {label}
          </a>
        ))}
      </nav>

      <CategorySection
        id="general"
        title="General"
        description="Site identity, login page content, and your own preferences"
        icon={SettingsIcon}
      >
        <SettingRow title="Site name">
          <form action="/api/settings/site-name" method="POST" className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              name="site_name"
              defaultValue={appSettings.site_name}
              maxLength={60}
              className="min-h-[44px] w-64 rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 py-2 font-semibold text-bg hover:bg-gold-hover"
            >
              Save
            </button>
          </form>
          <p className="mt-2 text-xs text-muted">Shown in the sidebar, the browser tab title, and on the login page.</p>
        </SettingRow>

        <SettingRow title="Rename pages" badge={<span className="rounded-full border border-gold-border px-2 py-0.5 text-[10px] text-gold-light">Private to you</span>}>
          <RenamePanel initial={resolveNavLayout(userSettings).labels ?? {}} />
        </SettingRow>

        <QuotesManager quotes={quotes} />

        <SettingRow
          title="Personal"
          badge={
            <span className="rounded-full border border-border-strong bg-chip-neutral px-2 py-0.5 text-[10px] font-medium text-muted">
              Not currently used
            </span>
          }
        >
          <form action="/api/settings/birth-year" method="POST" className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="birth_year" className="text-sm text-muted">
              Birth year
            </label>
            <input
              id="birth_year"
              type="number"
              name="birth_year"
              min={1900}
              max={new Date().getUTCFullYear()}
              defaultValue={userSettings.birth_year ?? undefined}
              placeholder="e.g. 1992"
              className="min-h-[44px] w-32 rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 py-2 font-semibold text-bg hover:bg-gold-hover"
            >
              Save
            </button>
          </form>
          <p className="mt-2 text-xs text-muted">
            Mutual Funds&apos; &ldquo;Safe SWP&rdquo; column uses the classic 4% rule instead, which doesn&apos;t need
            this. Each person signed in sets their own.
          </p>
        </SettingRow>
      </CategorySection>

      <CategorySection
        id="security"
        title="Security"
        description="Password, two-step login, vault encryption, and the devices signed in to your account"
        icon={VaultIcon}
      >
        <SettingRow title="Password">
          <ChangePassword
            twoStepOn={twoStep.enabled && !twoStep.emergencyOff}
            changedAt={passwordChangedAt}
            available={securityAvailable}
          />
        </SettingRow>
        <SettingRow title="Two-step login">
          {recoveryCodesLeftAfterLogin !== null && (
            <div className="mb-3 rounded-[10px] border border-warn-border bg-warn-wash px-4 py-2.5 text-sm font-medium text-warn">
              You signed in with a recovery code - {recoveryCodesLeftAfterLogin} left. If your phone is lost, turn
              two-step off and set it up again on your new phone, or make new recovery codes.
            </div>
          )}
          <TwoStepLogin
            enabled={twoStep.enabled}
            recoveryCodesLeft={twoStep.recoveryCodesLeft}
            emergencyOff={twoStep.emergencyOff}
            available={securityAvailable}
          />
        </SettingRow>
        <SettingRow title="Family Vault encryption">
          {vaultEncResult && (
            <div className="mb-3 rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 text-sm font-medium text-pos">
              Done: {vaultEncResult[1]} field(s) and {vaultEncResult[2]} document(s) encrypted. A backup was saved first.
            </div>
          )}
          {sp.vaultEnc === "error" && (
            <div className="mb-3 rounded-[10px] border border-neg-border bg-neg-wash px-4 py-2.5 text-sm font-medium text-neg">
              Stopped safely - nothing after the problem was changed. Check the server log; it&apos;s safe to try again.
            </div>
          )}
          <p className="mb-3 text-sm text-muted">
            Policy/account numbers, nominees, notes, contact phone numbers and emails, and uploaded documents are stored
            encrypted, so even someone reading the database directly sees only scrambled text.
          </p>
          {vaultEnc === null ? null : vaultPlainCount === 0 ? (
            <p className="text-sm">
              <span className="font-semibold text-pos">All encrypted.</span>
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              <p className="text-sm text-warn">
                Older data still in plain text: {vaultEnc.plainItemFields + vaultEnc.plainContactFields} field(s),{" "}
                {vaultEnc.plainDocuments} document(s).
              </p>
              {isOwner && (
                <form action="/api/admin/vault-encryption" method="POST">
                  <button
                    type="submit"
                    disabled={!backupStorageReady}
                    className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
                    title={backupStorageReady ? undefined : "Needs backups set up first"}
                  >
                    Back up, then encrypt older vault data
                  </button>
                </form>
              )}
            </div>
          )}
        </SettingRow>
        <SettingRow title="Signed-in devices">
          <ActiveSessions sessions={sessionViews} available={securityAvailable} />
        </SettingRow>
      </CategorySection>

      <CategorySection
        id="market-data"
        title="Market Data"
        description="Symbol resolution, sector constituents, and your Zerodha connection"
        icon={SectorsIcon}
      >
        <SettingRow title={`Unmapped symbols (${unmapped.length})`}>
          {unmapped.length === 0 ? (
            <p className="text-sm text-muted">Nothing unmapped — every ticker seen so far has a provider symbol.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {unmapped.map((s) => (
                <li key={s.id} className="flex items-center gap-2.5">
                  <span className="rounded-full border border-border-strong bg-chip-neutral px-2.5 py-0.5 text-xs font-semibold text-muted">
                    {s.market}
                  </span>
                  <span className="font-medium">{s.tv_ticker}</span>
                  <span className="text-xs text-muted">({s.exchange}) — price unavailable until mapped</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">
            Editing a mapping (Kite/Yahoo symbol) is coming with the live-provider wiring.
          </p>
        </SettingRow>

        <SettingRow title="Sector constituents (India)">
          <form
            action="/api/sectors/constituents"
            method="POST"
            encType="multipart/form-data"
            className="flex flex-wrap items-end gap-2.5"
          >
            <input type="hidden" name="market" value="IN" />
            <div>
              <label className="mb-1 block text-xs text-muted" htmlFor="sector-select">
                Sector
              </label>
              <select
                id="sector-select"
                name="sector"
                required
                className="min-h-[44px] rounded-lg border border-border-strong bg-field px-3 text-text"
              >
                {indiaSectors.map((s) => (
                  <option key={s.id} value={s.display_name}>
                    {s.display_name} {constituentCounts[s.display_name] ? `(${constituentCounts[s.display_name]})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted" htmlFor="csv-file">
                CSV (one ticker per line)
              </label>
              <input
                id="csv-file"
                type="file"
                name="file"
                accept=".csv,text/csv,text/plain"
                required
                className="min-h-[44px] rounded-lg border border-border-strong bg-field px-3 py-2 text-text file:mr-3 file:rounded-md file:border-0 file:bg-panel-alt file:px-2.5 file:py-1 file:text-text"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 py-2 font-semibold text-bg hover:bg-gold-hover"
            >
              Upload
            </button>
          </form>
          <p className="mt-2 text-xs text-muted">
            Replaces that sector&apos;s whole constituent list. Used for the Sectors page&apos;s traded-value column -
            refresh monthly.
          </p>

          <Suspense
            fallback={
              <div className="mt-4 border-t border-border pt-4 text-xs text-muted">Checking sector symbols…</div>
            }
          >
            <UnresolvedSectorSymbols email={session.email} q={sp.q} resolveStatus={sp.resolve} />
          </Suspense>
        </SettingRow>

        <SettingRow
          title="Import full stock directory (TradingView CSV)"
          badge={
            <span className="rounded-full border border-border-strong bg-chip-neutral px-2 py-0.5 text-[10px] font-medium text-muted">
              Approximate mapping
            </span>
          }
        >
          {stockImportResult && !stockImportResult.ok && (
            <div className="mb-3 rounded-[10px] border border-neg-border bg-neg-wash px-4 py-2.5 text-sm font-medium text-neg">
              Import failed - check the server logs. Safe to try again.
            </div>
          )}
          {stockImportResult?.ok && (
            <div className="mb-3 rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 text-sm text-pos">
              Populated {stockImportResult.sectorsPopulated} sector{stockImportResult.sectorsPopulated === 1 ? "" : "s"}{" "}
              with {stockImportResult.stocksImported} stocks (from {stockImportResult.stocksParsed} rows in the
              file). {stockImportResult.unmapped} stock{stockImportResult.unmapped === 1 ? "" : "s"} had no
              recognizable sector and were skipped.
            </div>
          )}
          <p className="mb-3 text-xs text-muted">
            One upload of a TradingView stock-screener export (needs Symbol, Description and Sector columns),
            auto-split across every India sector it touches. This is a best-effort mapping from TradingView&apos;s
            own broad sector categories to these 28 NSE-index sectors - not official index membership, which this
            app has no data source for - and it replaces each touched sector&apos;s whole constituent list, same as
            the single-sector upload above.
          </p>
          {!isOwner ? (
            <span className="text-xs text-muted">Only the account owner can run this import.</span>
          ) : (
            <form
              action="/api/admin/sector-constituents-import"
              method="POST"
              encType="multipart/form-data"
              className="flex flex-wrap items-end gap-2.5"
            >
              <input
                type="file"
                name="file"
                accept=".csv,text/csv,text/plain"
                required
                className="min-h-[44px] rounded-lg border border-border-strong bg-field px-3 py-2 text-text file:mr-3 file:rounded-md file:border-0 file:bg-panel-alt file:px-2.5 file:py-1 file:text-text"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
              >
                Import
              </button>
            </form>
          )}
        </SettingRow>

        <SettingRow title="Zerodha connection">
          {sp.zerodha === "connected" && (
            <div className="mb-3 rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 text-sm font-medium text-pos">
              Connected. India prices will start using Kite shortly.
            </div>
          )}
          {sp.zerodha === "error" && (
            <div className="mb-3 rounded-[10px] border border-neg-border bg-neg-wash px-4 py-2.5 text-sm font-medium text-neg">
              Couldn&apos;t connect — the Kite login was cancelled or failed. Try again.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                zerodhaSession
                  ? "border-pos-border bg-pos-wash text-pos"
                  : "border-border-strong bg-chip-neutral text-muted"
              }`}
            >
              {zerodhaSession ? "Connected" : "Not connected"}
            </span>
            {!isOwner ? (
              <span className="text-xs text-muted">Only the account owner can connect Zerodha.</span>
            ) : !kiteConfigured ? (
              <button
                type="button"
                disabled
                title="Needs a Kite Connect API key and secret, and Praveen's ₹500/month plan (BRIEF.md §2) - set KITE_API_KEY and KITE_API_SECRET first."
                className="min-h-[40px] cursor-not-allowed rounded-lg border border-border-strong bg-panel-alt px-3.5 text-sm font-medium text-muted"
              >
                Connect Zerodha
              </button>
            ) : (
              <a
                href={buildKiteLoginUrl()}
                className="flex min-h-[40px] items-center rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
              >
                {zerodhaSession ? "Reconnect Zerodha (10 seconds)" : "Connect Zerodha"}
              </a>
            )}
          </div>
          <p className="mt-2.5 text-xs text-muted">
            India prices use the mock provider until Zerodha is connected. Token expiry:{" "}
            {formatIst(zerodhaSession?.expiresAt ?? null)}. Kite logs out every day, so reconnecting daily is normal,
            not a problem. Reminder: the Kite Connect plan is a paid ₹500/month subscription (BRIEF.md §2) - this app
            never places orders through it, data access only.
          </p>
        </SettingRow>
      </CategorySection>

      <CategorySection
        id="trading"
        title="Trading"
        description="Strategy tags for your trades, and the health of your incoming alerts"
        icon={TradingIcon}
      >
        <StrategyTagsManager tags={strategyTags} />

        <SettingRow title="Alert health">
          {health.missingThisWeek && (
            <div className="mb-3 flex items-center gap-3 rounded-[10px] border border-neg-border bg-neg-wash px-4 py-3 font-medium text-neg">
              No alert has arrived yet this week (past Saturday 12:00 IST) — check TradingView&apos;s alert list and
              this webhook&apos;s URL/secret.
            </div>
          )}
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted">This week</dt>
              <dd className="text-base font-semibold">{health.acceptedThisWeek}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Previous week</dt>
              <dd className="text-base font-semibold">{health.acceptedLastWeek}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Rejected (this week)</dt>
              <dd className="text-base font-semibold text-neg">{health.rejectedThisWeek}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Last alert</dt>
              <dd className="text-base font-semibold">{formatIst(health.lastAlertAt)}</dd>
            </div>
          </dl>
        </SettingRow>
      </CategorySection>

      <CategorySection
        id="maintenance"
        title="Maintenance"
        description="Historical backfills, data downloads, and backup status"
        icon={RefreshIcon}
      >
        <SettingRow title="2-year sector history backfill">
          {backfillResult && !backfillResult.ok && (
            <div className="mb-3 rounded-[10px] border border-neg-border bg-neg-wash px-4 py-2.5 text-sm font-medium text-neg">
              Backfill failed - check the server logs. Safe to try again.
            </div>
          )}
          {backfillResult?.ok && (
            <div className="mb-3 rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 text-sm text-pos">
              <span className="font-medium">
                {backfillResult.market}: backfilled {backfillResult.sectorsStored} sector
                {backfillResult.sectorsStored === 1 ? "" : "s"}, {backfillResult.weeksStored} weeks total.
              </span>
              {Boolean(backfillResult.sectorsUnresolved) && (
                <> {backfillResult.sectorsUnresolved} sector(s) have no resolved symbol yet (see below).</>
              )}
              {Boolean(backfillResult.sectorsNoData) && (
                <> {backfillResult.sectorsNoData} sector(s) returned no price data - try again later.</>
              )}
            </div>
          )}
          <p className="mb-3 text-xs text-muted">
            Fetches 2 years of weekly index history (plus a 52-week warm-up for Mansfield RS) from Kite/Yahoo for
            every sector with a resolved index symbol, and stores it as source=&quot;backfill&quot; so Δ4/Δ13/Δ26/Δ52
            trend numbers have real history before your TradingView alerts have been running that long
            (BRIEF.md §7.2). Never overwrites a week that already came from a real alert. Safe to re-run any time.
          </p>
          {!isOwner ? (
            <span className="text-xs text-muted">Only the account owner can run the backfill.</span>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <form action="/api/admin/sector-backfill" method="POST">
                <input type="hidden" name="market" value="IN" />
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
                >
                  Backfill India sectors
                </button>
              </form>
              <form action="/api/admin/sector-backfill" method="POST">
                <input type="hidden" name="market" value="US" />
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
                >
                  Backfill US sectors
                </button>
              </form>
            </div>
          )}
        </SettingRow>

        <SettingRow title="Data downloads">
          <div className="flex flex-col gap-2.5">
            {[
              { key: "alerts", label: "Alerts" },
              { key: "trades", label: "My trades" },
              { key: "sector-snapshots", label: "Sector snapshots" },
            ].map((d) => (
              <div key={d.key} className="flex flex-wrap items-center gap-2.5">
                <span className="w-36 font-medium">{d.label}</span>
                <a
                  href={`/api/export/${d.key}?format=csv`}
                  className="rounded-lg border border-border-strong bg-panel-alt px-3 py-1.5 text-sm font-medium hover:bg-panel"
                >
                  Download CSV
                </a>
                <a
                  href={`/api/export/${d.key}?format=xlsx`}
                  className="rounded-lg border border-border-strong bg-panel-alt px-3 py-1.5 text-sm font-medium hover:bg-panel"
                >
                  Download Excel
                </a>
              </div>
            ))}
          </div>
        </SettingRow>

        <SettingRow
          title="Backups"
          badge={
            backupLog[0]?.status === "success" ? (
              <span className="rounded-full border border-pos-border bg-pos-wash px-2 py-0.5 text-[11px] font-semibold text-pos">
                Last backup OK
              </span>
            ) : backupLog[0]?.status === "failure" ? (
              <span className="rounded-full border border-neg-border bg-neg-wash px-2 py-0.5 text-[11px] font-semibold text-neg">
                Last backup failed
              </span>
            ) : null
          }
        >
          {sp.backup === "ok" && (
            <div className="mb-3 rounded-[10px] border border-pos-border bg-pos-wash px-4 py-2.5 text-sm font-medium text-pos">
              Backup saved.
            </div>
          )}
          {sp.backup === "error" && (
            <div className="mb-3 rounded-[10px] border border-neg-border bg-neg-wash px-4 py-2.5 text-sm font-medium text-neg">
              Backup failed - see the log below.
            </div>
          )}
          <p className="mb-3 text-sm text-muted">
            Every night at about 2 AM IST, every table is saved as one encrypted file in a private Vercel Blob store
            (separate from the database), kept for {BACKUP_KEEP_DAYS} days. Vault document files are copied too. Files are
            locked with your VAULT_ENC_KEY - keep a copy of that key in your password manager.
          </p>
          {!backupStorageReady && (
            <p className="mb-3 rounded-lg border border-warn-border bg-warn-wash px-3 py-2 text-sm text-warn">
              Not running yet: the private Blob store and CRON_SECRET still need adding in Vercel.
            </p>
          )}
          {backupLog.length > 0 && (
            <ul className="mb-3 divide-y divide-border rounded-lg border border-border text-sm">
              {backupLog.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3.5 py-2">
                  <span className={b.status === "success" ? "text-pos" : b.status === "failure" ? "text-neg" : "text-muted"}>
                    {b.status === "success" ? "✓" : b.status === "failure" ? "✗" : "…"}
                  </span>
                  <span className="font-medium">{formatIst(b.started_at)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted" title={b.detail ?? undefined}>
                    {b.detail ?? "running"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {isOwner && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2.5">
                <form action="/api/admin/backup/run" method="POST">
                  <button
                    type="submit"
                    disabled={!backupStorageReady}
                    className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
                  >
                    Back up now
                  </button>
                </form>
                <a
                  href="/api/admin/backup/export"
                  className="flex min-h-[40px] items-center rounded-lg border border-border-strong bg-panel-alt px-3.5 text-sm font-medium hover:bg-panel"
                >
                  Download everything (.json)
                </a>
              </div>
              {storedBackups.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted">
                    Saved backup files ({storedBackups.length})
                  </summary>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {storedBackups.map((f) => {
                      const date = f.pathname.replace(/^.*\//, "").replace(/\.mjb$/, "");
                      return (
                        <li key={f.pathname}>
                          <a
                            href={`/api/admin/backup/file?date=${date}`}
                            className="inline-block rounded-md border border-border-strong bg-panel-alt px-2.5 py-1 font-mono text-xs hover:bg-panel"
                          >
                            {date} · {Math.max(1, Math.round(f.size / 1024))} KB
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-2 text-xs text-muted">
                    Encrypted. Open one with <code>scripts/decrypt-backup.mjs</code>; put rows back with{" "}
                    <code>scripts/restore-backup.mjs</code> (dry run unless you add --yes, never deletes).
                  </p>
                </details>
              )}
            </div>
          )}
        </SettingRow>
      </CategorySection>
    </>
  );
}
