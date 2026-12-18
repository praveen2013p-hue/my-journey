import "@/components/nps/nps.css";
import "@/components/settings/settings.css";
import { QuotesManager } from "@/components/settings/QuotesManager";
import { RenamePanel } from "@/components/settings/RenamePanel";
import { StrategyTagsManager } from "@/components/settings/StrategyTagsManager";
import { SystemStatus } from "@/components/settings/SystemStatus";
import { DataFreshnessStrip } from "@/components/DataFreshnessStrip";
import { PageHeader } from "@/components/PageHeader";
import { AutoHideSetting } from "@/components/settings/AutoHideSetting";
import { PushNotifications } from "@/components/settings/PushNotifications";
import { ActiveSessions } from "@/components/settings/ActiveSessions";
import { PasskeyUnlock } from "@/components/settings/PasskeyUnlock";
import { TwoStepLogin } from "@/components/settings/TwoStepLogin";
import { ChangePassword } from "@/components/settings/ChangePassword";
import { LookAndFeel } from "@/components/settings/LookAndFeel";
import { MoreInfo, Notice, SettingCard, StatusPill, TabHero, fileCls, goldBtn, inputCls, plainBtn } from "@/components/settings/SettingCard";
import { ControlRoomArt, DishArt, PaletteArt, SafeArt, ShieldArt } from "@/components/settings/SettingsArt";
import { SettingsTabLink, SettingsTabs, type SettingsTabId } from "@/components/settings/SettingsTabs";
import { deviceLabel } from "@/lib/auth/device-label";
import { getTwoStepStatus } from "@/lib/auth/two-step";
import { getPasswordChangedAt, isLoginSecurityAvailable, listAuthSessions, listPasskeys } from "@/lib/db/auth-security";
import { KEEP_DAYS as BACKUP_KEEP_DAYS, listBackupLog, listStoredBackups } from "@/lib/backup/run";
import { isBackupStoreConfigured } from "@/lib/backup/store";
import { getVaultEncryptionStatus } from "@/lib/vault/encrypt-existing";
import { loadForSession } from "@/lib/auth/dal";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getAlertHealth } from "@/lib/alert-health";
import { WebhookUrls } from "@/components/settings/WebhookUrls";
import { ReplayAlertsButton } from "@/components/settings/ReplayAlertsButton";
import { TvLayoutCheck } from "@/components/settings/TvLayoutCheck";
import { layoutUrl } from "@/lib/tv-chart";
import { getConstituentCounts } from "@/lib/db/sector-constituents";
import { listAllQuotes } from "@/lib/db/quotes";
import { listSectorMap, seedSectorMapIfEmpty } from "@/lib/db/sector-map";
import { getAppSettings, getUserSettings, resolveNavLayout } from "@/lib/db/settings";
import { listStrategyTags } from "@/lib/db/strategy-tags";
import { listUnmappedSymbols } from "@/lib/db/symbol-map";
import { getFreshnessData } from "@/lib/freshness-data";
import { formatIst } from "@/lib/format-ist";
import { SECTOR_MAP_SEED } from "@/lib/sector-map-seed";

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

const ERROR_TEXT: Record<string, { tab: SettingsTabId; text: string }> = {
  empty_name: { tab: "general", text: "The site name can't be empty - nothing was changed." },
  invalid_birth_year: { tab: "general", text: "That birth year doesn't look right - nothing was changed." },
  invalid_upload: { tab: "trading", text: "That file couldn't be read. Pick a sector and a .csv file, then try again." },
  invalid_tv_layout: { tab: "trading", text: "That doesn't look like a TradingView chart layout link - nothing was changed. Copy the address from your chart's browser tab (tradingview.com/chart/AbCd1234/)." },
  invalid_tv_layout_snapshot: { tab: "trading", text: "That's a picture (snapshot) link, not your layout - nothing was changed. Copy the address bar of the open chart instead (tradingview.com/chart/AbCd1234/)." },
  invalid_tv_layout_idea: { tab: "trading", text: "That's a published idea link, not your layout - nothing was changed. Copy the address bar of your own open chart instead (tradingview.com/chart/AbCd1234/)." },
  empty_csv: { tab: "trading", text: "The file had no tickers in it - nothing was changed." },
};

/** Which tab to open when there is no #hash: the one whose result message is in the query string. */
function fallbackTab(sp: Record<string, string | undefined>): SettingsTabId {
  if (sp.error && ERROR_TEXT[sp.error]) return ERROR_TEXT[sp.error].tab;
  if (sp.vaultEnc || sp.recoveryCodesLeft) return "security";
  if (sp.backup || sp.backfill) return "maintenance";
  if (sp.tvLayout || sp.zerodha || sp.resolve || sp.stockImport || sp.uploaded || sp.q) return "trading";
  return "overview";
}

const COLORS = {
  look: "#c9a24a",
  identity: "#d6a85a",
  pages: "#9b8cd9",
  quotes: "#e3a76f",
  person: "#7fb0d9",
  password: "#d9a441",
  twoStep: "#5fbf8a",
  vault: "#c58ad9",
  devices: "#7fb0d9",
  symbols: "#7fb0d9",
  sectors: "#5fbf8a",
  directory: "#e3a76f",
  zerodha: "#e07b5f",
  tags: "#9b8cd9",
  tvLayout: "#5f9fe0",
  alerts: "#d9a441",
  backups: "#5fbf8a",
  downloads: "#7fb0d9",
  backfill: "#c9a24a",
};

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
    error?: string;
    uploaded?: string;
    tvLayout?: string;
  }>;
}) {
  const sp = await searchParams;
  const [
    session,
    [
    freshness,
    appSettings,
    health,
    unmapped,
    indiaSectors,
    constituentCounts,
    quotes,
    strategyTags,
    userSettings,
    securityAvailable,
    twoStep,
    authSessions,
    backupLog,
    storedBackups,
    vaultEnc,
    passwordChangedAt,
    passkeys,
    ],
  ] = await loadForSession((me) =>
    Promise.all([
      getFreshnessData(),
      getAppSettings(),
      getAlertHealth(),
      listUnmappedSymbols(),
      seedSectorMapIfEmpty(SECTOR_MAP_SEED).then(() => listSectorMap("IN")).then((rows) => rows.filter((r) => r.kind === "sector")),
      getConstituentCounts("IN"),
      listAllQuotes(),
      listStrategyTags(me.userId),
      getUserSettings(me.userId),
      isLoginSecurityAvailable(),
      getTwoStepStatus(me.email),
      listAuthSessions(me.email),
      listBackupLog(7).catch(() => []),
      isBackupStoreConfigured() ? listStoredBackups().catch(() => []) : Promise.resolve([]),
      getVaultEncryptionStatus().catch(() => null),
      getPasswordChangedAt(me.email),
      listPasskeys(me.email).catch(() => []),
    ]),
  );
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

  const isOwner = isOwnerEmail(session.email);
  const backfillResult = parseBackfillResult(sp.backfill);
  const stockImportResult = parseStockImportResult(sp.stockImport);
  const sectorsWithStocks = indiaSectors.filter((s) => constituentCounts[s.display_name]).length;
  const errorNote = sp.error ? ERROR_TEXT[sp.error] : undefined;
  const uploaded = sp.uploaded ? { sector: sp.uploaded.replace(/:\d+$/, ""), count: Number(sp.uploaded.split(":").pop()) } : null;

  const twoStepOn = twoStep.enabled && !twoStep.emergencyOff;
  const lastBackup = backupLog[0];
  const backupsHealthy = backupStorageReady && lastBackup?.status === "success";
  const activeQuotes = quotes.filter((q) => q.active).length;
  const tvLayoutId = resolveNavLayout(userSettings).tvLayout ?? null;
  const renamedCount = Object.values(resolveNavLayout(userSettings).labels ?? {}).filter(Boolean).length;

  /** The five things that keep the family's money pages safe - shown as a score on Overview and Security. */
  const safety = [
    {
      ok: securityAvailable && passwordChangedAt !== null,
      title: "Your own password",
      text: passwordChangedAt ? `Changed ${formatIst(passwordChangedAt)}` : "Still the one set up in Vercel - change it to one only you know.",
    },
    {
      ok: securityAvailable && twoStepOn,
      title: "Two-step login",
      text: twoStepOn ? `On - ${twoStep.recoveryCodesLeft} recovery code${twoStep.recoveryCodesLeft === 1 ? "" : "s"} left` : "Off - a phone code stops anyone who only has your password.",
    },
    {
      ok: vaultEnc !== null && vaultPlainCount === 0,
      title: "Family Vault locked",
      text: vaultEnc === null ? "Couldn't check right now." : vaultPlainCount === 0 ? "Everything is encrypted." : `${vaultPlainCount} older item(s) still in plain text.`,
    },
    {
      ok: backupsHealthy,
      title: "Nightly backups",
      text: !backupStorageReady ? "Not running yet - the backup store needs adding in Vercel." : lastBackup ? `Last: ${formatIst(lastBackup.started_at)} (${lastBackup.status === "success" ? "OK" : lastBackup.status})` : "Ready - the first one runs tonight.",
    },
    {
      ok: securityAvailable && sessionViews.length > 0 && sessionViews.length <= 5,
      title: "Only your devices",
      text: securityAvailable ? `${sessionViews.length} device${sessionViews.length === 1 ? "" : "s"} signed in - check you know each one.` : "Device list not switched on yet.",
    },
  ];
  const safeDone = safety.filter((s) => s.ok).length;

  const statusItems = [
    {
      label: "TradingView alerts",
      value: health.missingThisWeek ? "No alerts this week" : `${health.acceptedThisWeek} this week`,
      detail: `Last: ${formatIst(health.lastAlertAt)}`,
      tone: (health.missingThisWeek ? "bad" : health.rejectedThisWeek > 0 ? "warn" : "ok") as "ok" | "warn" | "bad",
      href: "#trading",
    },
    {
      label: "India prices",
      value: "Yahoo Finance",
      detail: "Free, about 15 min delayed",
      tone: "ok" as "ok" | "warn" | "bad",
      href: "#trading",
    },
    {
      label: "Symbol mapping",
      value: unmapped.length === 0 ? "All mapped" : `${unmapped.length} unmapped`,
      detail: "Tickers without a price source",
      tone: (unmapped.length === 0 ? "ok" : "warn") as "ok" | "warn" | "bad",
      href: "#trading",
    },
    {
      label: "Sector stocks",
      value: `${sectorsWithStocks}/${indiaSectors.length} sectors`,
      detail: "India sectors with a constituent list",
      tone: (sectorsWithStocks === indiaSectors.length ? "ok" : "warn") as "ok" | "warn" | "bad",
      href: "#trading",
    },
  ];
  const systemsOk = statusItems.every((i) => i.tone === "ok");

  const checklist = (
    <ul className="flex flex-col gap-3">
      {safety.map((s) => (
        <li key={s.title} className="set-check">
          <span className="set-check-mark" data-ok={s.ok} aria-hidden="true">
            {s.ok ? "✓" : "!"}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-text">
              {s.title}
              <span className="sr-only">{s.ok ? " - done" : " - to do"}</span>
            </div>
            <div className="text-xs text-muted">{s.text}</div>
          </div>
        </li>
      ))}
    </ul>
  );

  /* ─────────────────────────── Overview ─────────────────────────── */
  const jumps: Array<{ tab: SettingsTabId; emoji: string; title: string; text: string; tone: "ok" | "warn" | "bad" | "off"; pill: string; color: string }> = [
    {
      tab: "general",
      emoji: "🎨",
      title: "You & look",
      text: `Site look, privacy, site name, ${renamedCount ? `${renamedCount} renamed page${renamedCount === 1 ? "" : "s"}` : "page names"}, login quotes.`,
      tone: "ok",
      pill: `${activeQuotes} quotes`,
      color: COLORS.look,
    },
    {
      tab: "security",
      emoji: "🛡️",
      title: "Security",
      text: "Password, two-step login, vault lock and signed-in devices.",
      tone: safeDone === safety.length ? "ok" : safeDone >= 3 ? "warn" : "bad",
      pill: `${safeDone} of ${safety.length} safe`,
      color: COLORS.twoStep,
    },
    {
      tab: "trading",
      emoji: "📡",
      title: "Trading data",
      text: "Price source, symbols, sector stock lists, strategy tags and alert health.",
      tone: systemsOk ? "ok" : health.missingThisWeek ? "bad" : "warn",
      pill: systemsOk ? "All good" : "Needs a look",
      color: COLORS.zerodha,
    },
    {
      tab: "maintenance",
      emoji: "💾",
      title: "Backups & data",
      text: "Nightly encrypted backups, downloads to Excel, and history backfills.",
      tone: backupsHealthy ? "ok" : backupStorageReady ? "warn" : "off",
      pill: backupsHealthy ? "Backed up" : backupStorageReady ? "Check backups" : "Not set up",
      color: COLORS.backups,
    },
  ];

  const overview = (
    <>
      <TabHero
        kicker="Control room"
        title={systemsOk && safeDone === safety.length ? "Everything is running smoothly" : "Running - a few things could use a look"}
        art={<ControlRoomArt healthy={systemsOk} />}
      >
        Every switch that controls how My Journey looks, stays safe and gets its market data. Tap a card below to open
        that part.
      </TabHero>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {jumps.map((j, i) => (
          <SettingsTabLink
            key={j.tab}
            tab={j.tab}
            className="set-card set-card-in set-jump p-4 sm:p-5"
            label={`Open ${j.title}`}
            style={{ ["--set-color" as string]: j.color, animationDelay: `${i * 60}ms` }}
          >
            <span className="set-badge" aria-hidden="true">
              {j.emoji}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-text">{j.title}</span>
                <StatusPill tone={j.tone}>{j.pill}</StatusPill>
              </span>
              <span className="mt-1 block text-[13px] leading-relaxed text-muted">{j.text}</span>
            </span>
          </SettingsTabLink>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <SettingCard emoji="🛡️" title="How safe is your account?" help={`${safeDone} of ${safety.length} safety steps done.`} color={COLORS.twoStep}>
          {checklist}
          <SettingsTabLink tab="security" className={`${plainBtn} mt-4 w-full sm:w-auto`}>
            Open Security →
          </SettingsTabLink>
        </SettingCard>
        <SystemStatus items={statusItems} compact />
      </div>
    </>
  );

  /* ─────────────────────────── You & look ─────────────────────────── */
  const general = (
    <>
      <TabHero kicker="You & look" title="Make it feel like yours" art={<PaletteArt />}>
        How the site looks on this screen, what it&apos;s called, and the names in your menu. Page names are private
        to your login.
      </TabHero>
      {errorNote?.tab === "general" && <Notice tone="bad">{errorNote.text}</Notice>}

      <SettingCard emoji="🖌️" title="Look & feel" help="Full-site look, hiding amounts, and animations." color={COLORS.look}>
        <LookAndFeel />
      </SettingCard>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SettingCard emoji="🏷️" title="Site name" help="Shown in the sidebar, the browser tab and on the login page." color={COLORS.identity} delay={60}>
          <form action="/api/settings/site-name" method="POST" className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="site_name" className="sr-only">
              Site name
            </label>
            <input id="site_name" type="text" name="site_name" defaultValue={appSettings.site_name} maxLength={60} className={`${inputCls} min-w-0 flex-1`} />
            <button type="submit" className={goldBtn}>
              Save
            </button>
          </form>
        </SettingCard>

        <SettingCard
          emoji="🎂"
          title="Birth year"
          help="Each person signed in sets their own. Not used by any page right now (Mutual Funds' safe withdrawal uses the 4% rule instead)."
          badge={<StatusPill tone="off">Not used yet</StatusPill>}
          color={COLORS.person}
          delay={90}
        >
          <form action="/api/settings/birth-year" method="POST" className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="birth_year" className="sr-only">
              Birth year
            </label>
            <input
              id="birth_year"
              type="number"
              inputMode="numeric"
              name="birth_year"
              min={1900}
              max={new Date().getUTCFullYear()}
              defaultValue={userSettings.birth_year ?? undefined}
              placeholder="e.g. 1992"
              className={`${inputCls} w-36`}
            />
            <button type="submit" className={goldBtn}>
              Save
            </button>
          </form>
        </SettingCard>
      </div>

      <SettingCard
        emoji="✏️"
        title="Rename pages"
        help="Your own names for the menu and page titles."
        badge={<StatusPill tone="ok">Private to you</StatusPill>}
        color={COLORS.pages}
        delay={120}
      >
        <RenamePanel initial={resolveNavLayout(userSettings).labels ?? {}} />
      </SettingCard>

      <SettingCard
        emoji="💬"
        title="Login page quotes"
        help="One of these greets you on the sign-in page. Hide the ones you're tired of."
        status={<StatusPill tone="ok">{activeQuotes} showing</StatusPill>}
        color={COLORS.quotes}
        delay={150}
      >
        <QuotesManager quotes={quotes} />
      </SettingCard>
    </>
  );

  /* ─────────────────────────── Security ─────────────────────────── */
  const security = (
    <>
      <TabHero
        kicker="Security"
        title={safeDone === safety.length ? "Locked up tight" : `${safeDone} of ${safety.length} safety steps done`}
        art={<ShieldArt done={safeDone} total={safety.length} />}
      >
        The ring fills as each step below is done. Together they keep the family&apos;s money pages yours alone.
      </TabHero>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SettingCard emoji="✅" title="Your safety checklist" help="Green means done. Each card below has the switch." color={COLORS.twoStep}>
          {checklist}
        </SettingCard>

        <SettingCard
          emoji="🔑"
          title="Password"
          help="The key to your account."
          status={passwordChangedAt ? <StatusPill tone="ok">Your own</StatusPill> : <StatusPill tone="warn">Original</StatusPill>}
          color={COLORS.password}
          delay={60}
        >
          <ChangePassword twoStepOn={twoStepOn} changedAt={passwordChangedAt} available={securityAvailable} />
        </SettingCard>
      </div>

      <SettingCard
        id="two-step"
        emoji="📱"
        title="Two-step login"
        help="A code from your phone, asked for after your password."
        status={!securityAvailable ? <StatusPill tone="off">Not available</StatusPill> : twoStepOn ? <StatusPill tone="ok">On</StatusPill> : <StatusPill tone="warn">Off</StatusPill>}
        color={COLORS.twoStep}
        delay={90}
      >
        {recoveryCodesLeftAfterLogin !== null && (
          <Notice tone="warn">
            You signed in with a recovery code - {recoveryCodesLeftAfterLogin} left. If your phone is lost, turn two-step
            off and set it up again on your new phone, or make new recovery codes.
          </Notice>
        )}
        <TwoStepLogin enabled={twoStep.enabled} recoveryCodesLeft={twoStep.recoveryCodesLeft} emergencyOff={twoStep.emergencyOff} available={securityAvailable} />
      </SettingCard>

      <SettingCard
        id="passkey"
        emoji="🔓"
        title="Fingerprint or face unlock"
        help="An optional shortcut for the second step on this phone. The app code always still works."
        status={passkeys.length > 0 ? <StatusPill tone="ok">{passkeys.length} device{passkeys.length === 1 ? "" : "s"}</StatusPill> : <StatusPill tone="off">Not set up</StatusPill>}
        color={COLORS.twoStep}
        delay={100}
      >
        <PasskeyUnlock
          twoStepOn={twoStepOn}
          keys={passkeys.map((k) => ({ id: k.id, label: k.label, createdAt: k.created_at, lastUsedAt: k.last_used_at }))}
        />
      </SettingCard>

      <SettingCard
        emoji="🔐"
        title="Family Vault lock"
        help="Policy and account numbers, nominees, notes, contacts and uploaded documents are stored scrambled - even someone reading the database sees nonsense."
        status={vaultEnc === null ? undefined : vaultPlainCount === 0 ? <StatusPill tone="ok">All encrypted</StatusPill> : <StatusPill tone="warn">{vaultPlainCount} to lock</StatusPill>}
        color={COLORS.vault}
        delay={120}
      >
        {vaultEncResult && (
          <Notice tone="ok">
            Done: {vaultEncResult[1]} field(s) and {vaultEncResult[2]} document(s) encrypted. A backup was saved first.
          </Notice>
        )}
        {sp.vaultEnc === "error" && <Notice tone="bad">Stopped safely - nothing after the problem was changed. Check the server log; it&apos;s safe to try again.</Notice>}
        {vaultEnc === null ? (
          <p className="text-sm text-muted">Couldn&apos;t check the vault right now.</p>
        ) : vaultPlainCount === 0 ? (
          <p className="text-sm text-pos">Nothing left to do here.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            <p className="text-sm text-warn">
              Older data still in plain text: {vaultEnc.plainItemFields + vaultEnc.plainContactFields} field(s), {vaultEnc.plainDocuments} document(s).
            </p>
            {isOwner && (
              <form action="/api/admin/vault-encryption" method="POST">
                <button type="submit" disabled={!backupStorageReady} className={goldBtn} title={backupStorageReady ? undefined : "Needs backups set up first"}>
                  Back up, then encrypt older vault data
                </button>
                {!backupStorageReady && <p className="mt-1.5 text-xs text-muted">Needs nightly backups set up first (Backups &amp; data tab).</p>}
              </form>
            )}
          </div>
        )}
      </SettingCard>

      <SettingCard
        emoji="🙈"
        title="Auto-hide amounts"
        help="Like a banking app: money figures hide themselves when the app sits idle."
        color={COLORS.devices}
        delay={135}
      >
        <AutoHideSetting />
      </SettingCard>

      <SettingCard
        emoji="💻"
        title="Signed-in devices"
        help="Phones and computers using your account."
        status={securityAvailable ? <StatusPill tone="ok">{sessionViews.length} signed in</StatusPill> : undefined}
        color={COLORS.devices}
        delay={150}
      >
        <ActiveSessions sessions={sessionViews} available={securityAvailable} />
      </SettingCard>
    </>
  );

  /* ─────────────────────────── Trading data ─────────────────────────── */
  const trading = (
    <>
      <TabHero
        kicker="Trading data"
        title="Where your prices and alerts come from"
        art={<DishArt live={!health.missingThisWeek} />}
      >
        Your price source, TradingView alerts, and the stock lists behind the Sectors page.
      </TabHero>
      {errorNote?.tab === "trading" && <Notice tone="bad">{errorNote.text}</Notice>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SettingCard
          emoji="🔌"
          title="Price source"
          help="India and US stock prices come from Yahoo Finance, free and about 15 minutes delayed. No Zerodha login needed."
          status={<StatusPill tone="ok">Yahoo Finance</StatusPill>}
          color={COLORS.zerodha}
        >
          <p className="text-xs text-muted">Prices refresh about every 45 seconds while the market is open.</p>
        </SettingCard>

        <SettingCard
          emoji="📲"
          title="Phone notifications"
          help="A buzz for new alerts, stop-loss hits and due dates. Pick which, per device."
          color={COLORS.alerts}
          delay={45}
        >
          <PushNotifications />
        </SettingCard>

        <SettingCard
          emoji="🔔"
          title="Alert health"
          help="Are your TradingView alerts reaching the site?"
          status={health.missingThisWeek ? <StatusPill tone="bad">None this week</StatusPill> : health.rejectedThisWeek > 0 ? <StatusPill tone="warn">Some rejected</StatusPill> : <StatusPill tone="ok">Arriving</StatusPill>}
          color={COLORS.alerts}
          delay={60}
        >
          {health.missingThisWeek && (
            <Notice tone="bad">
              No alert has arrived yet this week (past Saturday 12:00 IST) - check TradingView&apos;s alert list and this
              webhook&apos;s URL/secret.
            </Notice>
          )}
          <dl className="grid grid-cols-2 gap-2.5">
            {[
              { k: "This week", v: String(health.acceptedThisWeek) },
              { k: "Previous week", v: String(health.acceptedLastWeek) },
              { k: "Rejected (this week)", v: String(health.rejectedThisWeek), neg: health.rejectedThisWeek > 0 },
              { k: "Last alert", v: formatIst(health.lastAlertAt) },
            ].map((d) => (
              <div key={d.k} className="min-w-0 rounded-xl border border-border bg-panel-alt/70 p-3">
                <dt className="text-xs text-muted">{d.k}</dt>
                <dd className={`mt-0.5 truncate text-base font-semibold tabular-nums ${d.neg ? "text-neg" : ""}`}>{d.v}</dd>
              </div>
            ))}
          </dl>
          {health.failedToProcess > 0 && (
            <div className="mt-3">
              <Notice tone="warn">
                {health.failedToProcess} alert{health.failedToProcess === 1 ? "" : "s"} reached the site but couldn&apos;t be saved
                (for example an exchange name the site didn&apos;t know yet).
              </Notice>
              {isOwner && <ReplayAlertsButton count={health.failedToProcess} />}
            </div>
          )}
          <WebhookUrls />
        </SettingCard>
      </div>

      <SettingCard
        emoji="📈"
        title="My TradingView chart"
        help="The chart buttons on this site open this layout of yours on TradingView, switched to the stock you tapped - with your indicators and drawings."
        status={tvLayoutId ? <StatusPill tone="ok">Layout saved</StatusPill> : <StatusPill tone="warn">Not set</StatusPill>}
        color={COLORS.tvLayout}
        delay={80}
      >
        {sp.tvLayout === "saved" && <Notice tone="ok">Saved. Tap the test button below once to check it opens.</Notice>}
        {sp.tvLayout === "cleared" && <Notice tone="ok">Cleared. Chart buttons open a plain TradingView chart.</Notice>}
        <form action="/api/settings/tv-layout" method="POST" className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="tv_layout" className="sr-only">
            TradingView chart link
          </label>
          <input
            id="tv_layout"
            name="tv_layout"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            defaultValue={tvLayoutId ? layoutUrl(tvLayoutId) : ""}
            placeholder="https://www.tradingview.com/chart/AbCd1234/"
            className={`${inputCls} min-w-0 flex-1 basis-72`}
          />
          <button type="submit" className={goldBtn}>
            Save
          </button>
        </form>
        <p className="mt-2.5 text-xs text-muted">
          How: open tradingview.com, signed in, with the chart layout you like. Copy the address from the browser bar (it looks like
          tradingview.com/chart/AbCd1234/) and paste it here. Empty it and save to go back to a plain chart.
        </p>
        {tvLayoutId && <TvLayoutCheck layoutId={tvLayoutId} />}
      </SettingCard>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <SettingCard
        emoji="🏷️"
        title="Strategy tags"
        help="Labels for your trades (like Breakout or Pullback), so you can see which setups work."
        status={<StatusPill tone={strategyTags.length ? "ok" : "off"}>{strategyTags.length} tag{strategyTags.length === 1 ? "" : "s"}</StatusPill>}
        color={COLORS.tags}
        delay={90}
      >
        <StrategyTagsManager tags={strategyTags} />
      </SettingCard>

      <SettingCard
        emoji="🧭"
        title={`Unmapped symbols`}
        help="Tickers from your alerts that don't have a price source yet."
        status={unmapped.length === 0 ? <StatusPill tone="ok">All mapped</StatusPill> : <StatusPill tone="warn">{unmapped.length} unmapped</StatusPill>}
        color={COLORS.symbols}
        delay={120}
      >
        {unmapped.length === 0 ? (
          <p className="text-sm text-muted">Nothing to do - every ticker seen so far has a price source.</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {unmapped.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full border border-border-strong bg-chip-neutral px-2.5 py-0.5 text-xs font-semibold text-muted">{s.market}</span>
                <span className="font-medium">{s.tv_ticker}</span>
                <span className="text-xs text-muted">({s.exchange}) - price unavailable until mapped</span>
              </li>
            ))}
          </ul>
        )}
        <MoreInfo label="Why can't I edit these?">These are filled in automatically from your TradingView alerts.</MoreInfo>
      </SettingCard>

      </div>

      <SettingCard
        emoji="🧺"
        title="Sector stock lists (India)"
        help="Which stocks belong to each sector - used for the Sectors page's traded-value column. Refresh monthly."
        status={<StatusPill tone={sectorsWithStocks === indiaSectors.length ? "ok" : "warn"}>{sectorsWithStocks}/{indiaSectors.length} sectors</StatusPill>}
        color={COLORS.sectors}
        delay={150}
      >
        {uploaded && (
          <Notice tone="ok">
            Saved {uploaded.count} stock{uploaded.count === 1 ? "" : "s"} for {uploaded.sector}.
          </Notice>
        )}
        <form action="/api/sectors/constituents" method="POST" encType="multipart/form-data" className="flex flex-wrap items-end gap-2.5">
          <input type="hidden" name="market" value="IN" />
          <div className="min-w-0">
            <label className="mb-1 block text-xs text-muted" htmlFor="sector-select">
              Sector
            </label>
            <select id="sector-select" name="sector" required className={`${inputCls} max-w-full`}>
              {indiaSectors.map((s) => (
                <option key={s.id} value={s.display_name}>
                  {s.display_name} {constituentCounts[s.display_name] ? `(${constituentCounts[s.display_name]})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-xs text-muted" htmlFor="csv-file">
              CSV (one ticker per line)
            </label>
            <input id="csv-file" type="file" name="file" accept=".csv,text/csv,text/plain" required className={fileCls} />
          </div>
          <button type="submit" className={goldBtn}>
            Upload
          </button>
        </form>
        <p className="mt-2 text-xs text-muted">Replaces that sector&apos;s whole list.</p>
      </SettingCard>

      <SettingCard
        emoji="📥"
        title="Import every sector at once"
        help="One TradingView stock-screener export, split across all India sectors automatically."
        badge={<StatusPill tone="off">Approximate</StatusPill>}
        color={COLORS.directory}
        delay={180}
      >
        {stockImportResult && !stockImportResult.ok && <Notice tone="bad">Import failed - check the server logs. Safe to try again.</Notice>}
        {stockImportResult?.ok && (
          <Notice tone="ok">
            Populated {stockImportResult.sectorsPopulated} sector{stockImportResult.sectorsPopulated === 1 ? "" : "s"} with {stockImportResult.stocksImported} stocks
            (from {stockImportResult.stocksParsed} rows in the file). {stockImportResult.unmapped} stock{stockImportResult.unmapped === 1 ? "" : "s"} had no
            recognizable sector and were skipped.
          </Notice>
        )}
        {!isOwner ? (
          <p className="text-xs text-muted">Only the account owner can run this import.</p>
        ) : (
          <form action="/api/admin/sector-constituents-import" method="POST" encType="multipart/form-data" className="flex flex-wrap items-end gap-2.5">
            <label htmlFor="directory-file" className="sr-only">
              TradingView CSV
            </label>
            <input id="directory-file" type="file" name="file" accept=".csv,text/csv,text/plain" required className={fileCls} />
            <button type="submit" className={goldBtn}>
              Import
            </button>
          </form>
        )}
        <MoreInfo>
          The file needs Symbol, Description and Sector columns. This is a best-effort mapping from TradingView&apos;s own
          broad sector categories to these 28 NSE-index sectors - not official index membership, which this app has no
          data source for - and it replaces each touched sector&apos;s whole list, same as the single-sector upload.
        </MoreInfo>
      </SettingCard>
    </>
  );

  /* ─────────────────────────── Backups & data ─────────────────────────── */
  const maintenance = (
    <>
      <TabHero
        kicker="Backups & data"
        title={backupsHealthy ? "Your data is backed up every night" : backupStorageReady ? "Backups are ready" : "Backups aren't running yet"}
        art={<SafeArt running={backupStorageReady} />}
      >
        A locked copy of everything is saved each night, away from the database. You can also download your data any
        time.
      </TabHero>

      <SettingCard
        emoji="🗄️"
        title="Nightly backups"
        help={`About 2 AM IST every night, every table is saved as one encrypted file, kept for ${BACKUP_KEEP_DAYS} days. Vault documents are copied too.`}
        status={
          lastBackup?.status === "success" ? (
            <StatusPill tone="ok">Last backup OK</StatusPill>
          ) : lastBackup?.status === "failure" ? (
            <StatusPill tone="bad">Last backup failed</StatusPill>
          ) : !backupStorageReady ? (
            <StatusPill tone="off">Not set up</StatusPill>
          ) : undefined
        }
        color={COLORS.backups}
      >
        {sp.backup === "ok" && <Notice tone="ok">Backup saved.</Notice>}
        {sp.backup === "error" && <Notice tone="bad">Backup failed - see the log below.</Notice>}
        {!backupStorageReady && <Notice tone="warn">Not running yet: the private Blob store and CRON_SECRET still need adding in Vercel.</Notice>}
        {backupLog.length > 0 && (
          <ul className="mb-3 divide-y divide-border rounded-xl border border-border text-sm">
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
                <button type="submit" disabled={!backupStorageReady} className={goldBtn}>
                  Back up now
                </button>
              </form>
              <a href="/api/admin/backup/export" className={plainBtn}>
                Download everything (.json)
              </a>
            </div>
            {storedBackups.length > 0 && (
              <details className="set-more text-sm">
                <summary className="inline-flex min-h-[32px] items-center gap-1.5 text-muted">
                  <span className="set-more-arrow" aria-hidden="true">
                    ▸
                  </span>
                  Saved backup files ({storedBackups.length})
                </summary>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {storedBackups.map((f) => {
                    const date = f.pathname.replace(/^.*\//, "").replace(/\.mjb$/, "");
                    return (
                      <li key={f.pathname}>
                        <a href={`/api/admin/backup/file?date=${date}`} className="inline-block rounded-md border border-border-strong bg-panel-alt px-2.5 py-1 font-mono text-xs hover:bg-panel">
                          {date} · {Math.max(1, Math.round(f.size / 1024))} KB
                        </a>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  Encrypted. Open one with <code>scripts/decrypt-backup.mjs</code>; put rows back with <code>scripts/restore-backup.mjs</code> (dry run unless
                  you add --yes, never deletes).
                </p>
              </details>
            )}
          </div>
        )}
        <MoreInfo label="Keep your key safe">
          Backups live in a private Vercel Blob store, separate from the database, and are locked with your VAULT_ENC_KEY.
          Keep a copy of that key in your password manager - without it the files can&apos;t be opened.
        </MoreInfo>
      </SettingCard>

      <SettingCard emoji="📊" title="Download your data" help="Open your alerts, trades or sector history in Excel." color={COLORS.downloads} delay={60}>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[
            { key: "alerts", label: "Alerts", emoji: "🔔" },
            { key: "trades", label: "My trades", emoji: "📈" },
            { key: "sector-snapshots", label: "Sector snapshots", emoji: "🧭" },
          ].map((d) => (
            <div key={d.key} className="rounded-xl border border-border bg-panel-alt/70 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true">{d.emoji}</span>
                {d.label}
              </div>
              <div className="mt-2.5 flex gap-2">
                <a href={`/api/export/${d.key}?format=xlsx`} className="flex min-h-[40px] flex-1 items-center justify-center rounded-lg border border-gold-border bg-gold-wash px-2 text-xs font-semibold text-gold-light hover:bg-gold-wash-strong">
                  Excel
                </a>
                <a href={`/api/export/${d.key}?format=csv`} className="flex min-h-[40px] flex-1 items-center justify-center rounded-lg border border-border-strong bg-panel px-2 text-xs font-medium hover:bg-panel-alt">
                  CSV
                </a>
              </div>
            </div>
          ))}
        </div>
      </SettingCard>

      <SettingCard
        emoji="⏪"
        title="2-year sector history"
        help="Fills in two years of weekly sector history so the trend numbers work before your own alerts have run that long. Safe to re-run."
        color={COLORS.backfill}
        delay={90}
      >
        {backfillResult && !backfillResult.ok && <Notice tone="bad">Backfill failed - check the server logs. Safe to try again.</Notice>}
        {backfillResult?.ok && (
          <Notice tone="ok">
            {backfillResult.market}: backfilled {backfillResult.sectorsStored} sector{backfillResult.sectorsStored === 1 ? "" : "s"}, {backfillResult.weeksStored} weeks total.
            {Boolean(backfillResult.sectorsUnresolved) && <> {backfillResult.sectorsUnresolved} sector(s) have no resolved symbol yet (see Trading data).</>}
            {Boolean(backfillResult.sectorsNoData) && <> {backfillResult.sectorsNoData} sector(s) returned no price data - try again later.</>}
          </Notice>
        )}
        {!isOwner ? (
          <p className="text-xs text-muted">Only the account owner can run the backfill.</p>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            <form action="/api/admin/sector-backfill" method="POST">
              <input type="hidden" name="market" value="IN" />
              <button type="submit" className={goldBtn}>
                🇮🇳 Backfill India sectors
              </button>
            </form>
            <form action="/api/admin/sector-backfill" method="POST">
              <input type="hidden" name="market" value="US" />
              <button type="submit" className={goldBtn}>
                🇺🇸 Backfill US sectors
              </button>
            </form>
          </div>
        )}
        <MoreInfo>
          Fetches 2 years of weekly index history (plus a 52-week warm-up for Mansfield RS) from Yahoo for every
          sector with a resolved index symbol, and stores it as source=&quot;backfill&quot; so Δ4/Δ13/Δ26/Δ52 trend numbers
          have real history (BRIEF.md §7.2). Never overwrites a week that already came from a real alert.
        </MoreInfo>
      </SettingCard>
    </>
  );

  return (
    <>
      <DataFreshnessStrip {...freshness} />
      <PageHeader title="Settings" subtitle="How My Journey looks, stays safe and gets its data - in plain words" />
      <SettingsTabs fallback={fallbackTab(sp)} panels={{ overview, general, security, trading, maintenance }} />
    </>
  );
}
