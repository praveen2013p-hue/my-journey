# Decisions

Every choice this file records is one BRIEF.md didn't settle. Safest default
picked, noted here, then kept moving — per BRIEF.md's own instruction not to
stop and ask for these.

## Infra / environment

- **Supabase project connected** (as of this entry). Until now, the app ran
  against a local JSON-file store (`lib/db/local-store.ts`) that mirrors the
  exact table/column shapes in `supabase/migrations/0001_init.sql`. Every
  repository function in `lib/db/*` checks `isSupabaseConfigured()` and
  calls the real Postgres query when Supabase env vars are present,
  otherwise falls back to the local store — so wiring in the real project
  was flipping env vars, not a rewrite. The local store still exists and is
  still what runs with no Supabase configured (e.g. a fresh clone, or local
  dev with an empty `.env.local`): it lives under the OS temp directory
  (`os.tmpdir()`), not the project folder, since a Vercel deployment's
  bundle is read-only and `/tmp` is the only writable path a serverless
  function gets — and `/tmp` is wiped on every cold start and isn't shared
  between concurrent instances, so without Supabase two people (or two
  requests) could see different data. None of that applies now that
  Supabase is connected.
- **Mock-session `userId` resolves to a real Supabase Auth user, not the
  raw email** (`lib/auth/supabase-user-id.ts`), once Supabase is
  configured. Every per-user table (`trades`, `strategy_tags`,
  `user_settings`, `stock_notes`, `weekly_reflections`) has
  `user_id uuid references auth.users (id)` — a real foreign key — so
  inserting the email string as `user_id` would fail outright. Instead,
  the first time each allow-listed email is seen, the service-role admin
  API looks it up (or lazily creates it, `email_confirm: true`, no
  password) in `auth.users` and uses that row's real id from then on. This
  keeps "pick your account" working exactly as before while making every
  per-user table Supabase-compatible immediately, without waiting on full
  Google OAuth. When real Google sign-in is wired up later, signing in
  with the same email is expected to link to this same row (Supabase
  matches existing users by email by default) — worth re-confirming at
  that point, not assumed here.
- **Cache Components (Next.js 16's new default caching model) is turned
  off** (`next.config.ts`). This is a small, always-dynamic, two-user app
  (live prices, per-user auth) — the simpler "nothing cached unless you
  opt in" model is safer than the new prerendering-by-default one for a
  private dashboard with no public, cacheable pages.
- **Test runner: Vitest**, not Jest — faster, zero-config TypeScript/ESM
  support, nothing in BRIEF.md specified one.
- **Local dev persistence: a single JSON file**, not SQLite. Avoids a
  native-binary dependency (`better-sqlite3`) that may not install cleanly
  in every environment. Fine for a 2-user dev store; irrelevant once
  Supabase is wired in.

## Schema

- **Added `app_settings`** (single global row: `site_name`, default sector
  RS benchmarks per market) — not explicitly listed in BRIEF.md §4, but §2
  says the site name is "global," while `user_settings` is per-user
  (RLS `user_id = auth.uid()`). A genuinely global value can't live in a
  per-user table, so it gets its own one-row table. `user_settings` keeps
  theme, timezone, and `last_seen_alerts_at`.
- **Mock auth for Phase 1** (`lib/auth/mock.ts`): a signed cookie holding
  one of the two allow-listed emails, standing in for real Google OAuth
  until Supabase + Google OAuth credentials exist. The allow-list check
  (`ALLOWED_EMAILS` env var) runs the same way it will for real auth, so
  swapping in Supabase Google sign-in later changes only how the cookie
  gets set, not how the rest of the app reads "who is logged in."
- **Username + password sign-in** (`lib/auth/login-credentials.ts`,
  replacing the earlier "pick your email, type a shared access code" flow):
  configured as `LOGIN_USERS="username:password,username2:password2"`,
  index-matched to `ALLOWED_EMAILS` - the Nth pair signs in as the Nth
  allow-listed email. Each account now has its own credential instead of
  one shared secret guarding a public email picker, and the login page no
  longer lists either email in the page source. The underlying identity
  (the real email every per-user table and Supabase `auth.users` row is
  keyed by) is unchanged - this only changes what proves which account you
  are.

## Breakouts/Pullbacks page and mock data

- **Mock live prices are not anchored to each alert's trigger price.**
  `lib/providers/mock.ts` derives a price purely from a hash of the
  provider symbol (so it's stable and drifts slowly), with no notion of
  "this ticker's trigger was ₹566." Demoing with the India mock, "%  since
  trigger" and the "Extended >20%" flag will look exaggerated (e.g.
  KALYANKJIL showing +248%). This is cosmetic to this mock-only demo
  session, not a real bug — Kite will supply real India prices once
  connected, and the same code path (live price vs. stored trigger price)
  is unit-tested against realistic numbers in `lib/breakouts-data.test.ts`.
  Anchoring the mock to each trigger price was considered and rejected: it
  would mean threading alert data into a provider interface that must stay
  symbol-in/price-out for Kite and Yahoo too.
- **US quotes may show "unavailable" in this sandboxed dev environment.**
  The Yahoo provider is real (not mocked), and this container's outbound
  network is restricted, so `yahoo-finance2` calls typically fail here —
  the page handles that exactly as BRIEF.md §17.5 asks (no crash, no
  quote shown, nothing retried in a tight loop). On Vercel, with normal
  outbound network access, US quotes work. Set `FORCE_MOCK_US=true` to
  demo entirely offline instead.
- **Column chooser and CSV/Excel export are not built in Phase 1.**
  BRIEF.md §7.1 lists them, but neither is in the Phase 1 "Done when"
  checklist (§12), and CSV/Excel export is explicitly a Settings → Phase 3
  item (§7.6). Sorting and the sticky header (the parts that matter most
  for actually using the table) are built. Revisit column-choosing if it
  turns out to be missed.
- **Sector context in the side panel is a placeholder until Phase 2.**
  It shows the alert's own `sector`/`industry` text (real, from the
  webhook payload) but not each sector's Stage/RS/focus-star, since that
  needs the `sector_constituents` mapping and `sector_metrics` engine,
  both Phase 2 work (BRIEF.md §7.2, §12).

## Phase 2

- **The sector-board payload's own `focus` field is never trusted
  directly.** BRIEF.md §7.2 gives the app its own focus rule (Stage 2 +
  RS > 0 + Δ4 > 0 + Δ13 > 0) and says to make it "a small configurable
  function" - so `lib/sector-metrics.ts` always recomputes `is_focus`
  from what's actually stored, even when the payload says `focus: true`.
  With only one week of history, Δ13 is unknowable, so a sector that the
  Pine script marks focus can still show as "Stage 2 + RS > 0" (10
  points) rather than "focus" (15) in the Quality Score until enough
  weekly snapshots exist - confirmed in
  `lib/webhook/process.test.ts`.
- **Quality Score's sector-strength bucket needs an explicit
  `sector_constituents` upload** (ticker -> one of the 28 tracked India
  sectors / US sectors+industries) - it never infers this from the
  alert's own free-text `sector`/`industry` fields, since those are
  TradingView's own categories and don't reliably match the tracked
  index names. Until Praveen uploads a sector's constituents, every
  stock in it scores 0/missing for that bucket - correct and honest, not
  a bug.
- **Quality Score is recomputed per affected week whenever a sector-board
  snapshot arrives** (`recomputeQualityForWeek`, BRIEF.md §9), not on a
  schedule - the only thing that can change is the sector-strength
  bucket, so re-running it on every relevant webhook hit is cheap and
  always current.
- **India's sector-index 1W price change stays "—" for 24 of 28
  sectors.** Same honesty principle as symbol mapping: BRIEF.md §5c gives
  confirmed TradingView symbols for only 4 India sectors (Bank, PSU Bank,
  IT, Defence); the rest need a live Kite instruments-dump lookup this
  app doesn't have yet. Their Stage/RS (from the webhook) work fine
  regardless - only the index's own weekly price change is affected.

## Performance (found after deploying to Vercel)

- **The market regime fetch (India + US Weinstein stage) no longer blocks
  any page's server render.** It used to be awaited in the shared
  `(app)/layout.tsx`, so every single page - Dashboard, Breakouts,
  Settings, all of them - waited on a real Yahoo Finance network call
  before responding. On Vercel's serverless functions, which get recycled
  constantly, the in-memory 1-hour cache almost never got to help, so
  this was effectively a live Yahoo round-trip on every page view -
  confirmed by timing requests before/after (warm pages went from
  blocking on an external call to under 250ms locally). Fixed by moving
  it to `/api/regime` + `lib/use-regime.ts`, fetched client-side after
  the page has already painted; the Sidebar dots and the red banner
  briefly show "—" and fill in a moment later instead of holding up
  everything behind them.
- **The Sectors page no longer always recomputes sector_metrics.** It
  used to call `computeAndStoreSectorMetrics` unconditionally on every
  view, which (for US) makes a Yahoo call per sector/industry for the 1W
  price and the traded-value engine - up to ~30 external calls on one
  page load. The webhook already recomputes this the moment a
  sector-board snapshot arrives, so the page now only recomputes as a
  fallback when nothing has been computed yet for that week.

## Phase 3 - Performance page

- **No real nightly cron for `price_history` backfill.** BRIEF.md §15
  says daily closes are "updated by the nightly job," but this app has no
  Vercel Cron set up yet (nightly backup, weekly sector refresh, and this
  are all cron items BRIEF mentions that don't exist - a bigger, separate
  piece of infra than the Performance page itself). Instead,
  `lib/price-history-backfill.ts` fetches and stores a ticker's daily
  closes **on demand**, the first time the Performance page needs them for
  a date range, and skips re-fetching once the most recent trading day is
  already stored - so a real cron can be added later purely as "call this
  same function for every tracked ticker on a schedule" without changing
  how the page reads the data.
- **"Max gain/drawdown since trigger" is close-to-close, not
  intraday.** `price_history` only stores daily closes (BRIEF.md's own
  schema), so these are the best/worst *closing* prices since the trigger
  week, not the literal intraday high/low. With the India mock provider,
  this can look unintuitive in a demo: the mock's daily-history series and
  its live-quote series are two independently-seeded mock generators (see
  the existing "mock prices aren't anchored to trigger price" note above),
  so a "max drawdown since trigger" can come back positive (price never
  closed below the trigger in the mock series) - shown in muted grey, not
  red, exactly because it isn't a real drawdown. Real Kite/Yahoo data
  won't have this artifact.
- **Trade stats' "max drawdown" (§15.1) is a currency amount, not a %.**
  The peak-to-trough decline in cumulative realised P&L, in the trade's
  own currency - this app never tracks account size, so a true
  percentage-of-capital drawdown isn't knowable (lib/trade-stats.ts).
- **"If I had held" is labelled indicative**, per BRIEF.md §17.4: any
  site-calculated number from Kite/Yahoo data (not something TradingView
  itself sent) is the site's own best-effort math, shown as a chip on the
  section, not a silent fact.

## Connecting the real TradingView alerts

- **The webhook secret can also travel in the URL's query string**
  (`?secret=...`), not only the alert message's `"secret"` field
  (`lib/webhook/process.ts` - `processWebhookQuickPath`'s new optional
  `querySecret` parameter; the body wins when it actually has a secret).
  Found necessary once Praveen's real alerts were inspected (via the
  TradingView MCP's alert-log tool): his two stock-alert scripts
  (`W-Stage2 - US`/`- INDIA`) already build the *exact* JSON this site
  expects, secret included - but the `Sector Board – Weekly` alert's
  message is built entirely inside a Pine `alert()` call with no
  `"secret"` field, and that same script/alert also still feeds Praveen's
  Google Sheet (BRIEF.md §2, "keep that untouched"). Editing the live
  script to add one would risk that working Sheet pipeline for an app
  feature. Putting the secret in the URL instead needs no Pine edit at
  all: duplicate the alert in TradingView (never edit the original). The
  README documents this as the fallback for exactly this situation.
- **Production `WEBHOOK_SECRET` was set to match what's already embedded
  in Praveen's live Pine scripts** (seen in the same alert-log
  inspection - never written down here or anywhere else in the repo),
  rather than asking him to change three real, currently-working alerts
  to a new secret. Zero message edits needed for the two stock-alert
  duplicates as a result - only the sector-board duplicate needs the
  URL's `?secret=` fallback above.

## Zerodha Kite Connect (India live data)

- **India switches from mock to the real Kite provider the moment
  `KITE_API_KEY`/`KITE_API_SECRET` are set** (`lib/providers/index.ts`) -
  not conditioned on "is there a valid token right now." Once connected
  at all, an expired daily login should show the last good cached price
  marked stale (BRIEF.md §10: "fall back to last close, never crash"),
  which `lib/quotes-cache.ts` already does whenever a provider returns
  nothing - silently swapping back to fabricated mock numbers on a lapsed
  Kite session would be worse, not more honest.
- **Plain `fetch` calls instead of the `kiteconnect` npm SDK**
  (`lib/zerodha/auth.ts`, `lib/providers/kite.ts`) - only three REST
  calls are ever needed (build the login URL, exchange `request_token`,
  quotes/historical), so a whole SDK dependency for that is more surface
  than it's worth.
- **Token expiry is estimated as the next 6:00 AM IST**, since Kite's API
  never actually returns an explicit expiry - it just invalidates the
  previous day's session around that time (`lib/zerodha/auth.ts`'s
  `next6amIst`). Shown in Settings so "reconnect" never comes as a
  surprise.
- **Historical candles need Kite's own numeric `instrument_token`, not a
  trading symbol** - `lib/zerodha/instruments.ts` fetches and caches
  NSE's full instruments dump (a large CSV) once per process (24h TTL)
  and looks up each ticker by `tradingsymbol`. The parser reads the token
  and symbol columns positionally rather than with a general CSV parser,
  since both come before the one column (`name`) that can itself contain
  a comma - tested against exactly that case.
- **The 2-year sector index history backfill (BRIEF.md §7.2) is now
  built** - see the dedicated section below. (Stock-level history for
  Performance's "if I had held"/shortlist stats already backfills itself
  on demand per ticker, `lib/price-history-backfill.ts` - that part
  needed no new infra, just the rate limiter above.)
- **No nightly Saturday refresh cron for Kite data either** - same
  reasoning as the backup/health crons already noted above: real infra
  that doesn't exist yet, not quietly assumed to work.
- **Performance page: quote/history lookups for a whole shortlist run in
  parallel, not one ticker at a time.** Found immediately after Zerodha
  went live: `lib/performance-data.ts` used to `await` a quote fetch and
  a history backfill per ticker inside a plain `for` loop - invisible
  with the near-instant mock provider, but with a real provider (Kite or
  Yahoo) each of those is a genuine network round trip, and a shortlist
  of dozens of triggered stocks made the whole page painfully slow.
  Fixed by resolving all symbol mappings, batching the quote fetch into
  one call, and running the per-ticker history backfills with
  `Promise.all` instead. Also made concurrent instrument-token lookups
  (`lib/zerodha/instruments.ts`) share one in-flight fetch of Kite's
  (multi-MB) instruments dump instead of each starting their own.
- **A real rate limiter (`lib/rate-limiter.ts`) now throttles every Kite
  historical-candles call to ~3/second** (BRIEF.md §7.2/§11's own number).
  The parallelization above wasn't the whole story: Praveen reported
  "almost all pages" slow, not just Performance, and
  `lib/db/sector-metrics-orchestrator.ts` + `lib/traded-value.ts` already
  fired off every sector's (and every sector's every constituent's)
  history fetch via `Promise.all` - correct for the mock/Yahoo providers,
  but against Kite's real ~3 req/s limit that's hundreds of concurrent
  requests at once, almost certainly getting throttled/slowed by Kite
  itself. One shared, lazily-armed limiter (no persistent timer, so it
  behaves on a serverless instance) wraps the single network call inside
  `lib/providers/kite.ts`'s `fetchDailyCandles`, so it holds regardless
  of which page or job is asking - sector-metrics recompute, Performance,
  and the price-history backfill can all be in flight at once and still
  never exceed Kite's real limit. Quotes are exempt - one batched call
  covers any number of symbols, so there's nothing to throttle there.

## 2-year sector index history backfill (BRIEF.md §7.2)

- **Scope: sector INDEX history, not every ticker.** The brief's "2 years
  of weekly index history (plus 52 weeks warm-up for RS)" is about
  `sector_snapshots` (stage + Mansfield RS per sector per week), so
  `Δ4/Δ13/Δ26/Δ52` trend numbers mean something immediately instead of
  being null until 52+ real weekly alerts have fired. Per-ticker daily
  history (Performance's "if I had held"/shortlist stats) already
  backfills itself on demand - that's `lib/price-history-backfill.ts`,
  untouched here. Traded value is also untouched: it's "this week vs its
  own trailing 10-week average," computed fresh every time from recent
  constituent history, not something 2 years of itself is useful for.
- **Split into a pure engine + a thin orchestrator**, same shape as
  `lib/sector-metrics.ts`/`lib/db/sector-metrics-orchestrator.ts`:
  `lib/sector-backfill.ts` turns a plain array of weekly closes (sector +
  benchmark) into stage/mrs/vsMa/chg4/focus rows, fully unit-testable
  with no DB or provider involved; `lib/db/sector-backfill-orchestrator.ts`
  fetches daily candles per sector (via the existing provider interface,
  so it's Kite for India and Yahoo for US automatically), aggregates to
  Friday-ending weeks, and writes the result.
- **Fetches ~1 year more than it stores** (104 stored weeks + 52-week RS
  warm-up + ~34 weeks for the 30-week MA's own warm-up) so the *first*
  stored week already has a real stage and mrs, not nulls that only
  resolve a year into looking at the chart.
- **Never overwrites an `'alert'`-sourced week (BRIEF.md §17.4).** The
  orchestrator reads existing snapshot history first, skips any week a
  sector already has from a real webhook, and only writes the rest -
  backfilled rows are tagged `source: 'backfill'` same as before. Re-running
  is safe: it just re-fetches and overwrites its own prior backfill rows.
  Bulk-upserts one call per sector (`upsertSectorSnapshotsBulk`) rather
  than one request per week - at 104+ weeks x ~28 sectors, one-row-at-a-time
  would be both far too slow for a single request and far too chatty
  against Supabase's free tier.
- **Found and fixed a pre-existing bug while wiring this up**: sector
  index symbols are stored TradingView-style with an exchange prefix
  (`sector_map.provider_symbol`, e.g. `"NSE:BANKNIFTY"`), but
  `lib/zerodha/instruments.ts`'s instrument-token lookup is an exact match
  against Kite's own `tradingsymbol` column, which has no such prefix -
  so every sector index lookup (not just the backfill; the existing "1W
  index price change" on the Sectors page too) was silently returning no
  data. Fixed with `stripExchangePrefix()` in `lib/providers/kite.ts`,
  applied before every instrument-token lookup; stock tickers never carry
  a prefix so it's a no-op for them.
- **Still honest about what it can't resolve yet**: only 4 of India's 28
  sectors have a brief-confirmed symbol (`sector-map-seed.ts`) - the rest
  show up as "no resolved symbol yet" in the backfill's own result banner
  (same sectors Settings already lists as "unresolved sector indices").
  India's benchmark for Mansfield RS (`NIFTY_TOTAL_MKT`, `lib/regime.ts`)
  is itself unresolved against a real Kite instrument - so even the 4
  resolved India sectors will likely backfill `stage` correctly but `mrs:
  null` until a real Kite tradingsymbol for that benchmark is confirmed.
  US is fully resolved (11 sectors + 18 industries, real ETF tickers via
  Yahoo) and should backfill both stage and mrs cleanly.
- **Triggered manually from Settings** (owner-only, same `isOwnerEmail`
  gate as Connect Zerodha) rather than running automatically on first
  Kite connect - BRIEF.md calls it "on first run" but an unattended,
  rate-limited batch job across ~28 sectors is exactly the kind of thing
  that should be a deliberate click, not something that silently fires
  (and silently fails) the moment a token is saved. `maxDuration = 60` on
  the route since even rate-limited this is doing real work, not an
  instant API call.
- **First real run confirmed the suspicion above**: all 4 of India's
  "known" sector symbols (`BANKNIFTY`, `CNXPSUBANK`, `CNXIT`,
  `NIFTY_IND_DEFENCE`) returned "no price data" even with Zerodha
  genuinely connected - they're TradingView's names for these indices,
  not necessarily Kite's own `tradingsymbol`. Rather than guess the real
  ones (risk of silently fetching the wrong index), added a small
  owner-only "Find a sector's real Kite symbol" tool on Settings:
  `lib/zerodha/instruments.ts` now also parses and caches just the
  `INDICES`-segment rows from the same instrument dump it was already
  fetching (`parseIndexInstruments` - reads `segment`/`exchange` from the
  *end* of the CSV line, since `name` is the field that can contain a
  comma, same reasoning as the existing tradingsymbol/token parse), and
  `searchIndexInstruments` matches a query against both tradingsymbol and
  name. The owner searches (e.g. "bank"), sees Kite's real index names,
  and confirms the right one per sector (`setSectorSymbol`, new
  `/api/admin/sector-map-resolve` route) - no code change or redeploy
  needed to fix a wrong symbol, and the same tool works for any of the
  24 still-unresolved India sectors as he confirms them over time.

## Site-wide performance pass + UI cleanup + feature batch (16-issue request)

- **Root cause of "every page is slow", confirmed by reading the code,
  not guessed**: `lib/breakouts-data.ts` and `lib/dashboard-data.ts` both
  called `listAlerts({})` with NO filter - a `select("*")` of every alert
  ever stored, JSON blob columns (`raw`/`fundamentals`/`quality_breakdown`)
  included, just to reduce it to one value (the latest week_ending, or a
  "new since last visit" count). `lib/db/alerts.ts`'s `getLatestWeekEnding`
  is now a narrow `ORDER BY week_ending DESC LIMIT 1`, and a new
  `countAlertsCreatedAfter` is a `COUNT`, not a fetch-then-`.length`.
  Scales with "how many alerts have ever existed," which only ever grows -
  not something to re-pay on every single page view.
- **Pullbacks' own extra slowness**: `buildRow`'s "original breakout"
  lookup (`findLatestBreakout`) and its symbol-mapping lookup
  (`getSymbolMapping`) were both called once PER ROW - an N+1 that hits
  Pullbacks twice (symbol mapping + breakout lookup) for every pullback on
  the page. Both are now fetched once per distinct market present on the
  page (`listSymbolMappingsForTickers`, one `listAlerts({market,
  signalType:"breakout"})` per market) and looked up in memory per row.
- **Dashboard/Sectors fetched the sector-backfill's own full history on
  every view**: `listSectorSnapshotHistory` has no limit by design (the
  ranking engine's Δ52 needs real lookback, and the 2-year-backfill
  orchestrator needs the full history to detect which weeks already came
  from a real alert) - but `lib/sectors-page-data.ts` only ever needed the
  last ~16 weeks (a 13-week sparkline + the current week). New
  `listRecentSectorSnapshotHistory(market, sinceWeekEnding)` bounds that
  one call site; the ranking engine and the backfill orchestrator keep
  using the full-history function untouched.
- **Breakouts/Pullbacks' initial JS bundle included `lightweight-charts`**
  (confirmed: a 176KB/56KB-gzipped chunk) even when no row was selected,
  because `BreakoutsTable` statically imported `SidePanel`, which
  statically imports the chart. `SidePanel` is now `next/dynamic(...,
  {ssr:false})` with a skeleton `loading` fallback - that chunk now only
  downloads once a row is actually clicked.
- **Loading skeletons** (`components/Skeleton.tsx` + a `loading.tsx` per
  route) for Dashboard/Breakouts/Pullbacks/Journal/Settings, so a slow
  server render shows a skeleton instead of a frozen blank page -
  independent of the fixes above, since even a fast page has *some*
  render time.
- **Top banners removed from the shared layout, not patched per-page**:
  `RegimeBannerClient` lived in `app/(app)/layout.tsx`, so it rendered on
  every single page - that's why it showed up on Breakouts/Pullbacks even
  though neither page ever imported it. Deleted outright (not hidden):
  Dashboard already has its own dedicated `RegimeCard` widget, and the
  Sidebar already shows India/US stage as small dots on every page, so
  nothing is lost. `DataFreshnessStrip` ("Prices updated"/"Alerts
  received") is removed from Breakouts/Pullbacks specifically (asked for);
  Dashboard/Journal/Settings keep it since nobody asked to remove it
  there.
- **Settings sidebar "jumping to the bottom" bug, found and fixed**: the
  sidebar `<aside>` had no sticky positioning, so with `flex`'s default
  `align-items: stretch` it stretched to match the *main content's*
  height - on a long page (Settings), the email/sign-out block at the
  bottom of the sidebar's own flex column got pushed down to match that
  height, landing at the very bottom of the whole page. Fixed with
  `sticky top-0 self-start h-screen overflow-y-auto` - CSS-only, no
  layout restructuring. Mobile was never affected (separate drawer).
- **Quotes manager collapsible**: wrapped the (potentially long) quotes
  list in a native `<details>` with a bounded, scrollable inner list
  instead of letting it grow the whole Settings page. The login page's
  own quote display (`LoginQuoteRotator`) shows one quote at a time and
  was never affected by this.
- **Dashboard grade/pullback counts are now links** (Issues 9/10) to the
  matching filtered Breakouts/Pullbacks view (market + week + grade)
  instead of static numbers.
- **"Add to ▾" (Issues 11/12)**: a small extensible dropdown
  (`components/journal/AddToButton.tsx`) added to every Breakouts/
  Pullbacks row, Journal only for now, a disabled "Watchlist (soon)"
  placeholder for later. Found and fixed a real pre-existing bug while
  doing this: the side panel's "Log trade" button was `disabled` with a
  stale `title="Journal arrives in Phase 3"` - Journal shipped a long
  time ago (Phase 3 is done), the button was just never wired up
  afterwards. It now uses the same `AddToButton`.
- **Live ticker search (Issue 13)**: `lib/db/alerts.ts`'s
  `searchTickerSuggestions` (debounced 250ms client-side in
  `FilterBar.tsx`) matches on ticker first, then sector/industry text.
  Honesty note: the data model has no company-name field anywhere -
  TradingView's alert payload only ever sends ticker/exchange/sector/
  industry - so "name" matching is approximated via sector/industry, not
  a real company name. A real one would need a new ticker->name mapping
  table, out of scope here.
- **Reset all data (Issue 14)**: scoped to the currently-selected market
  only, never both - the app already treats India/US as separate journals
  everywhere else (the Journal page's own copy says so), so one click
  wiping both would be a surprising landmine. Confirmation requires
  typing "RESET", stronger than the plain `confirm()` already used for
  single-trade delete, since this can erase many trades at once.
- **Per-trade delete with confirmation (Issue 15) was already built** -
  every trade row already had a Delete button with a `confirm()` dialog.
  No change needed; verified it still works after the other edits.
- **P&L calendar (Issue 16) is a new feature, not a bug fix** - audited,
  there was no calendar anywhere in the app before this. Built
  `lib/journal-calendar.ts` (pure, fully unit-tested month-grid engine)
  rendered by `components/journal/PnlCalendar.tsx`. Scope decision: a
  day's P&L is the sum of REALISED P&L for trades whose `sell_date` falls
  that day (closed trades only - open trades already have a home on the
  Open trades table/Dashboard). Timezone-safety was the explicit worry
  here, so this code never relies on `date-fns format()` reading a
  UTC-built Date's *local* getters (a real, if currently dormant, trap
  that `lib/time.ts`'s pre-existing `weekEndingForAlert` happens to also
  have, masked only because Vercel's Node runtime defaults to TZ=UTC) -
  every date string in `journal-calendar.ts` is built manually from
  `getUTC*` components. New `lib/time.ts`'s `todayInMarketTimezone`
  (same fix) picks the calendar's default month correctly in IST
  regardless of the server process's own timezone.

## Dashboard: "Open trades & P&L" replaced with "Market snapshot"

- Requested directly: remove the Open trades/P&L widget from Dashboard,
  show broad index levels instead (Nifty 50/Sensex/Midcap 100/Smallcap
  100 for India; a sensible US equivalent, since none was specified -
  chose S&P 500/Nasdaq/Dow Jones, the standard US market trio). Open
  trades/P&L wasn't deleted as a feature - it already lives on the
  Journal page; `components/dashboard/OpenTradesCard.tsx` and
  `lib/dashboard-open-trades.ts` were deleted since Dashboard was their
  only caller.
- **India never falls back to Yahoo.** Yahoo has no reliable Midcap-100/
  Smallcap-100 ticker, and this app's own stated principle for India
  (`lib/providers/index.ts`'s own comment) is "show unavailable, don't
  substitute a different provider's numbers" - so `lib/market-snapshot.ts`
  only ever uses Kite for India (`kite.getIndexQuotes`, a new method
  alongside the existing `getQuotes`, needed because indices aren't
  per-market stock tickers - Sensex is BSE, not NSE, so each needs its
  own explicit exchange rather than `getQuotes`'s "always NSE" shortcut).
  When Zerodha isn't connected, all four India indices show "unavailable"
  together, not three real numbers and two silently-wrong ones.
- **Symbols used** (same honesty-first lesson as the sector-symbol mixup
  earlier in this file): `NSE:NIFTY 50`, `BSE:SENSEX`, `NSE:NIFTY MIDCAP
  100`, `NSE:NIFTY SMLCAP 100`, hardcoded in `lib/market-snapshot.ts`.
  These are Kite's standard, widely-documented index tradingsymbols, not
  a guess the way `BANKNIFTY` turned out to be - but I have no live Kite
  session to verify them from this sandbox. Unlike the sector symbols,
  there's no Settings UI to fix these without a code change if one is
  wrong (they're constants, not a `sector_map` row) - if any shows blank
  once deployed with Zerodha connected, tell me which one and I'll adjust
  the symbol directly.
- US routes through `getProviderForMarket("US")`, not the Yahoo singleton
  directly, so `FORCE_MOCK_US` still works for tests/offline demos - the
  same pattern every other Yahoo-backed feature in this app already uses.

## Bug found testing the sector board alert live, 2026-11-25

- Praveen fired his real "Sector Board – Weekly" Pine script live
  (market open) to verify the whole pipeline end to end. The alert fired
  and the webhook returned 200 OK, which looked like success - but
  Vercel's own runtime-error log showed the *deferred* storage step
  failing every time with a `ZodError` on `rows[n].rsUp`.
- Root cause: the Pine script sends `"rsUp":null` for a sector whose
  `mrsChg` is `na` (not enough RS history yet - true for a couple of this
  user's actual sectors, e.g. newer/thinner ones). `SectorRowSchema` in
  `lib/webhook/schemas.ts` had `rsUp: z.boolean().optional()` - missing
  `.nullable()`, unlike every sibling field (`rs`, `vsMA`, `chg4`), which
  were already `.nullable().optional()`. Zod validates the whole payload
  as one object, not row-by-row, so one bad `rsUp` anywhere in `rows`
  rejected the entire snapshot - not just that one sector (a sharper
  problem than §17.6's "partial snapshot" case, which is about a
  shortened `rows` array, not a type mismatch inside a row).
- Why this looked like success: §17.1's "never throw out of deferred
  work" principle (`processAcceptedPayload`'s try/catch, logs and moves
  on) means a 200 OK to TradingView only ever meant "the secret was
  valid and we queued it for processing" - never "it was stored." This
  is correct behavior for the webhook contract, but means a schema bug
  like this one is invisible from TradingView's side entirely; only
  Vercel's runtime-error log (or Settings -> Alert health, which tracks
  `alerts_raw.processed_at`/`reason`) would show it.
- Fixed with one token: `rsUp: z.boolean().nullable().optional()`.
  `lib/webhook/process.ts` already did `row.rsUp ?? null` on the
  consuming side, so nothing else needed to change. Added a regression
  test (`lib/webhook/process.test.ts`) that reproduces the exact failure
  (two rows, one with `rsUp: null`) and asserts both rows are actually
  stored - confirmed it fails without the fix (0 rows stored) and passes
  with it.

## Auto-suggested sector symbols in Settings

- Resolving the 24 still-unconfirmed India sector symbols one at a time
  (manual search box, type a query, read results, type the symbol into a
  separate form) was the obvious next bottleneck once the alert pipeline
  was fully verified live. Settings now runs a search *automatically*
  per unresolved sector (`sectorSearchKeyword(display_name)` through the
  existing `searchIndexInstruments`) and shows up to 3 candidates as
  one-click buttons right next to each unresolved sector chip - a form
  posting straight to the existing `/api/admin/sector-map-resolve` route,
  no typing needed when a match is found. The manual search box stays as
  the fallback for sectors `sectorSearchKeyword` can't find (e.g. where
  TradingView's name and Kite's diverge further than stripping "&" and
  parentheticals can bridge).
- `sectorSearchKeyword` only strips the two things TradingView's naming
  carries that Kite's real index names don't (a parenthetical aside like
  "PSE (PSU cos)", and "&" as in "EV & New Auto") - it doesn't attempt
  anything smarter (abbreviation expansion, synonym lists), since a wrong
  "smart" guess risks matching confidently to the wrong index, which is
  worse than "no match, use the search box."
- Still not solved by this: the Mansfield RS benchmark
  (`BENCHMARK_SYMBOL.IN` in `lib/regime.ts`, currently the placeholder
  `"NIFTY_TOTAL_MKT"`) isn't a `sector_map` row - it's a hardcoded
  constant, so there's nothing for this UI to resolve. Fixing it needs
  the real Kite tradingsymbol found (e.g. via the manual search box,
  searching "total market" or "nifty 500") and then a one-line code
  change here, the same way the market-snapshot index symbols work.

## Sectors page: click a sector, see its stocks

- Requested directly: clicking a sector should show all its stocks, not
  just the ranking numbers. "All its stocks" is the uploaded constituent
  list (`sector_constituents` - Settings' CSV upload), not just whichever
  ones happen to have triggered an alert this week - the latter is
  already visible via Breakouts/Pullbacks' sector filter.
- Same shape as Breakouts' row-click side panel, for consistency:
  clicking a `SectorsTable` row opens `ConstituentsPanel`, which fetches
  `GET /api/sectors/constituents?market=&sector=` (same route the CSV
  upload already POSTs to - a natural place to colocate the read) and
  shows each ticker with a live quote via the existing `useQuotes` hook.
  Day's % change comes from the quote's own `previousClose`, same as
  everywhere else - there's no "trigger price" to compare against for a
  ticker that was never an alert.
- A constituent that's never appeared in an alert has no `symbol_map` row
  yet (that row is only created when an alert first mentions a ticker),
  so it shows "unavailable" rather than a guessed provider symbol - new
  `getConstituentQuoteRows` batches the `symbol_map` lookup once per
  sector (not once per ticker - the same N+1 lesson as
  `lib/breakouts-data.ts`).
- `AddToButton`'s `alertId` is now `string | null` (was required) so the
  panel can offer "Add to Journal" for a constituent with no alert behind
  it at all - the id-suffix used for form element ids falls back to the
  ticker when there's no alert id to use instead.

## Settings page: stream the Kite auto-suggest section instead of blocking

- Reported as "the site is very slow loading everything." The real culprit
  was narrower: Settings was awaiting up to ~24 Kite index searches (one
  per unresolved sector, for the auto-suggest feature above) before
  rendering anything at all, and each search can trigger a re-fetch of
  Kite's multi-MB NSE instrument dump on a cold serverless instance.
- Fix: moved the "Unresolved sector indices" and "Find a sector's real
  Kite symbol" blocks into their own async Server Component
  (`UnresolvedSectorSymbols`) wrapped in `<Suspense>`. The rest of
  Settings (site name, alert health, quotes, tags, CSV upload) now
  renders immediately; this one section streams in separately.

## Sectors page: total stocks + RS>0 breadth per sector

- Requested directly: show, per sector, the total number of uploaded
  constituent stocks, and of those, how many have RS (Mansfield RS,
  `mrs`) above 0 as of their latest alert. Added as two new sortable
  columns ("Stocks", "RS > 0") on the main `SectorsTable` - one row per
  sector already, so a column fit more naturally than reusing the
  per-sector `ConstituentsPanel` drill-down built above.
- `rsAbove0`/`totalStocks` are both `null` (shown as "—") for a sector
  with no constituent CSV uploaded yet - never a guessed 0.
- New `getLatestMrsForTickers(market, tickers[])` in `lib/db/alerts.ts`:
  one batched query for every ticker on the page, not one per ticker -
  same N+1 lesson as the rest of this codebase. "Latest" means the
  ticker's most recent alert by `triggered_at`, across both signal types,
  so an old breakout's RS doesn't outrank a newer pullback's.
- New `listConstituentsBySector(market)` in `lib/db/sector-constituents.ts`:
  one query for every sector's tickers, instead of one `listConstituents`
  call per sector.
- While already touching `SectorsTable.tsx`: hoisted its `SortHeader` out
  of render to module scope (same "component created during render" fix
  already applied to `BreakoutsTable.tsx` earlier) rather than add two
  more instances of a pre-existing lint error.

## Feature backlog (not building yet, 2026-11-25)

Asked what else a technical analyst would want, given the existing
Weinstein-stage + Mansfield-RS foundation. Parked here, not built:

- Market breadth indicator (% of stocks above 30W MA, or new-highs vs
  new-lows count) - confirms the Market Regime light with real breadth.
- Stock RS Rating as a 1-99 percentile vs the whole universe (raw `mrs`
  isn't comparable across stocks on its own).
- Double RS confirmation - a stock's RS within its own sector, not just
  vs the market benchmark, to separate true leaders from sector riders.
- Distribution-day counter - high-volume down weeks on the benchmark or
  leading stocks, as an early Stage-3 warning.
- Sector rotation matrix - historical RS rank per sector by week as a
  grid, instead of one sector's sparkline at a time.
- Stage-duration backtest from the existing `price_history` store -
  average weeks in Stage 2 before a breakout succeeds vs fails back.

Second round, asked again for "world class" ideas - still just parked:

- RS/price divergence warning - price makes a new high but RS doesn't
  confirm, an early Stage-3 top signal.
- Volatility Contraction Pattern (VCP) detection - tightening range/ATR
  before breakout, feeding into the existing A/B/C grade as a filter.
- R-multiple risk management in the Journal - ATR-based stop suggestion
  and position sizing by risk %, trades tracked in R-multiples not just
  ₹/$ P&L.
- Quality Score back-test/calibration - check whether Grade A/B/C and
  Quality Score actually predict realized journal P&L, not just assumed.
- Composite Risk-On/Risk-Off score - one number from market breadth +
  sector rotation + benchmark stage, instead of three separate signals.
- FII/DII flow overlay (India) - institutional buy/sell flow as a macro
  confirmation layer at index Stage transitions.

## Building 7 of the 12 backlog features, 2026-11-25

Asked to "build all" 12. Investigated first and found 3 (market breadth,
RS/price divergence, VCP) need a new continuous per-stock weekly price
history subsystem that doesn't exist yet, and FII/DII has no integrated
data source - presented this and the user chose to build the 7 feasible
ones now, leaving those 4 as backlog (unchanged above). What shipped:

- **Stock RS Rating**: `lib/rs-rating.ts`'s `computeRsRatingPercentiles`
  - a 1-99 percentile rank of a ticker's latest `mrs` among every ticker
  this app has ever alerted on in its market (new
  `getLatestMrsForAllTickers` in `lib/db/alerts.ts`), not "the whole
  market." New "RS Rating" column on Breakouts/Pullbacks.
- **Double RS confirmation**: `lib/constituent-rs.ts`'s `withSectorRs` -
  a constituent's own RS vs its sector's median RS (leader/laggard/in
  line). Lives in its own file, not inside
  `lib/db/sector-constituents.ts`, to avoid a module import cycle
  (`sector-constituents.ts` -> `sector-context.ts` -> `alerts.ts` would
  loop back). Wired into `ConstituentsPanel`'s existing stock-list table
  via the same `/api/sectors/constituents` route.
- **Sector rotation heatmap**: `lib/sector-rotation.ts` ranks each
  sector by `mrs` within each of the last 13 weeks (sectors only, not
  industries - rotation is a sector-level concept) from snapshot history
  already fetched elsewhere. New grid on the Sectors page,
  `RotationHeatmap`.
- **Distribution-day counter**: `lib/distribution-days.ts` - the
  classic IBD/O'Neil rule (benchmark closes down >=0.2% on higher volume
  than the prior day), counted over the last 25 sessions for the
  benchmark only (one symbol, not every stock - keeps it cheap under
  Kite's 3 req/s historical-data limit). Needed `DailyBar` to carry
  `volume` (previously parsed by Kite's candle fetch, then dropped) -
  added to `lib/providers/types.ts` and all three providers
  (Kite/Yahoo/mock). Shown as a line under each market's index list on
  Dashboard's Market snapshot card. For India this stays "—" until the
  benchmark's real Kite symbol is resolved (same known gap as the regime
  light itself).
- **Composite Risk-On/Risk-Off score**: `lib/risk-score.ts` - a
  documented heuristic (not a calibrated model) averaging whichever of
  three signals are available: benchmark Weinstein stage, % of sectors
  in Stage 2 this week (a sector-level stand-in for breadth), and
  sectors' average 1-week RS change. New `RiskScoreCard` on Dashboard.
- **R-multiple risk management**: added an optional `stop_loss` to
  trades (nullable, never required). `lib/trade-stats.ts`'s `rMultiple`
  is null whenever there's no stop, or the stop isn't below the buy
  price (no defined risk to divide by) - this app only tracks a buy
  then a sell, no short-side field. New field on both "add to Journal"
  forms (`AddToButton`, `AddTradeModal`), an "R" column on closed
  trades, and an "Avg R-multiple" stat card.
  **Needs a Supabase migration before this works in production**:
  `supabase/migrations/0002_trades_stop_loss.sql` adds the column.
  Confirmed via Vercel that this project's `NEXT_PUBLIC_SUPABASE_URL`/
  `SUPABASE_SERVICE_ROLE_KEY` are set, i.e. production really runs
  against Supabase (not the local JSON store) - so trade creation/update
  will error referencing `stop_loss` until that migration is run in the
  Supabase SQL editor.
- **Quality Score calibration**: `lib/quality-calibration.ts` groups
  closed trades (only ones logged from an alert, via `trade.alert_id`)
  by their alert's Grade and by Quality Score bucket (0-39/40-59/
  60-79/80-100), showing win rate/avg return/avg R per bucket - whether
  the score actually predicted the outcome, not assumed. New
  `getAlertsByIds` batched lookup in `lib/db/alerts.ts`. New
  `QualityCalibrationTable` section on the Performance page.

## Mutual Funds: manual monthly tracker, 2026-11-25

- Requested directly: replace the user's Google Sheet, where they
  manually tracked one overall mutual fund portfolio month by month.
  Asked two scoping questions before building (getting this wrong means
  re-entering years of history): confirmed **one aggregate number**
  (not per-scheme), and confirmed each month's entry is **that month's
  contribution + current portfolio value** - "total invested to date"
  is never stored, only derived by summing every month's contribution
  up to and including that month (`lib/mutual-fund-stats.ts`'s
  `buildMutualFundView`) - one fewer number to type (and get wrong)
  each month. India-only (₹), since that's this user's context; no
  market toggle like Journal/Breakouts.
- New `mutual_fund_entries` table (`supabase/migrations/
  0003_mutual_fund_entries.sql`), one row per user per calendar month
  (`unique (user_id, month)`), same per-user RLS pattern as `trades`.
  `lib/db/mutual-funds.ts` repo mirrors `trades.ts`'s shape
  (list/get/upsert-by-month/update/delete).
- All date math in `lib/mutual-fund-stats.ts` (`shiftMonth`,
  `monthLabel`) is plain integer arithmetic on "yyyy-mm-01" strings,
  never a `Date` object - the same reason as `lib/journal-calendar.ts`.
  "vs last month" / "vs same month last year" on the dashboard only
  fill in when an entry for that *exact* calendar month exists - never
  approximated from whichever entry happens to be array-adjacent (a
  skipped month shows "—", not a wrong comparison).
- New `/mutual-funds` page: `MutualFundDashboard` (totals + both period
  comparisons), `YearSection` (one collapsible `<details>` per year,
  most recent year first, months newest-first within it, inline
  edit/delete per month - same pattern as `TradesTable`'s
  `CloseTradeForm`), `AddEntryModal` (re-submitting an existing month
  replaces it, by design - the upsert-by-month constraint). New sidebar
  nav entry + `MutualFundIcon`.
- Verified live in a browser (not just unit tests): added 6 months
  across 2019/2020/2026, confirmed the dashboard, year rollups and
  per-month cumulative-invested all recompute correctly after an edit
  and after a delete, on both desktop and mobile viewports.

## Mutual Funds: Planned and Withdrawn columns, 2026-11-25

- Two more optional per-month fields, requested directly: `planned_amount`
  ("required amount to be invested, as per your plan" - purely
  informational, shown next to Added, color-coded green/red by whether
  that month's Added met or missed it, with a one-line legend) and
  `withdrawal` (any amount pulled out that month).
- Unlike `planned_amount`, `withdrawal` **does** feed the math: it nets
  out of "invested to date" and the year rollup's "Added" total, the
  same direction a contribution moves it the other way - money
  withdrawn is money no longer in the fund. `buildMutualFundView`'s
  running sum is now `amount_added - withdrawal` per month, not just
  `amount_added`.
- New additive migration (`0004_mutual_fund_planned_withdrawal.sql`)
  rather than editing `0003` - the same reason `stop_loss` got its own
  `0002` instead of changing `0001`: a migration already run against
  the live database can't be edited after the fact.
- Verified live: a month with Added >= Planned shows green, a month
  short of Planned shows red, and a withdrawal correctly reduces both
  that month's and the year's invested total.

## Mutual Funds: XIRR, 2026-11-25

- Requested directly, both "at final level and individual month level."
  The simple gain % already shown doesn't account for *when* each
  contribution/withdrawal happened - XIRR (Extended IRR, Actual/365 day
  count, same convention Excel/Sheets and SEBI mutual-fund disclosures
  use) is the number that actually does, so it's a real upgrade, not
  just an extra stat.
- New `lib/xirr.ts`: a from-scratch bisection solver (`computeXirr`),
  dependency-free like the rest of this app's math. No closed-form
  solution exists for XIRR, hence the numerical solve; bisection over
  Newton-Raphson because it can't diverge, which matters more here than
  raw speed for a handful of monthly cash flows. `daysSinceEpoch` only
  ever subtracts two `Date.UTC(...)` millisecond values - never reads
  one back through a local getter - so it can't hit the timezone bug
  documented at the top of `lib/mutual-fund-stats.ts`.
- Found and fixed one real bug before shipping: when every cash flow
  falls on the same calendar day (e.g. a month's own contribution and
  its current_value, both dated that month), every discount factor is
  1 regardless of rate, so NPV(rate) is a constant - bisection would
  otherwise return whatever the midpoint of its search range happened
  to be (a nonsense ~450% on the first iteration) instead of recognizing
  there's no rate to solve for. Added an explicit same-day guard; caught
  by a test built from the simplest real case (the very first month,
  where no time has passed), not discovered by accident.
  Tests include one hand-solved multi-flow case (quadratic formula,
  solved independently of the code under test) as a cross-check beyond
  the simple single-period cases.
- `lib/mutual-fund-stats.ts`'s `buildMutualFundView` computes one XIRR
  per row - "point-in-time," using every contribution/withdrawal up to
  and including that month plus that month's own `current_value` as the
  terminal "if I cashed out now" flow. The dashboard's "final" XIRR is
  just the latest row's value, not a separate calculation - verified an
  earlier month's XIRR is unaffected by what the portfolio does later.
  New "XIRR" column (per month) and dashboard stat (overall), both
  green/red by sign. Verified live with the same 10%-in-one-year case
  used in the unit tests.

## Mutual Funds: Valuation/Change columns, 2026-11-25

- Requested directly: rename the per-month table's "Invested to date"
  column to "Valuation", and turn "Current value" into a calculated
  "how much has profit/loss moved" column instead of a static number.
- The absolute current value isn't actually lost - it's recoverable as
  Valuation + Gain, both still shown - so replacing it with a computed
  delta loses no information while directly answering what was asked.
  New `pnlChangeAbs` on `MutualFundEntryView` (`lib/mutual-fund-stats.ts`):
  this month's Gain minus the exact previous calendar month's Gain,
  null (not approximated from an older month) when that exact prior
  month has no entry - same "never guess from array adjacency" rule as
  `vsLastMonth`/`vsLastYear`. New "Change" column, ▲/▼ and green/red.
- Verified live: Jan (first entry) shows "—" for Change; Feb's Gain
  rose 200→800 shows "▲ ₹600"; Mar's Gain fell back to 200 shows
  "▼ −₹600" - both exactly the hand-computed deltas.

## Mutual Funds: Safe SWP column, 2026-11-25

- Requested directly: a "Safe SWP @ 4% of the portfolio" column after
  Notes, as a monthly figure, asterisked, with a footnote naming the
  assumptions (life expectancy 90, nothing left as legacy, returns
  at that month's own XIRR).
- Built as the literal flat-4%-of-current-value figure (`current_value
  * 0.04 / 12`), not a full amortizing annuity calculation that drains
  the portfolio to exactly zero by age 90 - that would need the user's
  current age as an input (how many years remain until 90), which isn't
  captured anywhere in this app. The footnote states the stated
  assumptions as the rationale/methodology behind calling 4% "safe" for
  this profile, matching what was asked almost verbatim, rather than as
  live variables feeding a different formula. Flagged this choice to
  the user; a true "exhaust to zero by a target age using this month's
  XIRR" version is a well-defined, buildable follow-up once they give a
  current age (or birth year) to compute years remaining from.
- Verified live: a ₹3,00,000 portfolio shows exactly ₹1,000/mo
  (300000 × 4% ÷ 12).

## Mutual Funds: Safe SWP becomes a real depletion calculation, 2026-11-25

- Asked for the missing input (current age) flagged in the previous
  entry; user gave their birth year (1992). Replaced the flat-4% figure
  with the real calculation offered: the level monthly withdrawal that
  runs that month's portfolio down to **exactly zero by age 90**,
  assuming it keeps earning that month's own XIRR - a standard
  loan/annuity amortization formula run in reverse (the fund pays the
  investor), not a flat percentage.
- Birth year is **per-user** (new `user_settings.birth_year`,
  migration `0005_user_settings_birth_year.sql`), not a hardcoded
  constant - Praveen and his wife have different birth years and each
  signs in separately. New "Personal" section on the Settings page;
  only the year is asked for (not month/day), so age at a given month
  is approximated as `(that month's year − birth year)`.
  `lib/mutual-fund-stats.ts` takes `birthYear` as a parameter rather
  than reading it itself, keeping the module pure/no-I/O.
- `safeSwpMonthly` is null whenever it can't be honestly computed: no
  birth year set yet, that month's XIRR is itself undefined (e.g. the
  very first entry), or that point in time is already at or past 90 -
  never a guessed number. The Mutual Funds page shows a banner linking
  to Settings when birth year isn't set yet.
- `amortizedPayment` and `monthsUntilTargetAge` are exported and
  tested directly (not only through the full pipeline) - one test
  cross-checks against a well-known amortization-table constant
  (₹100,000 principal, 1%/month, 12 payments → ₹8,884.88), independent
  of this app's own XIRR solver.
- Verified live end-to-end: a ₹11,00,000 portfolio with exactly 10%
  XIRR (hand-verified in an earlier entry) and birth year 1992, as of
  Jan 2026 (age 34, 56 years to 90), shows ₹8,814/mo - matches the
  hand-calculated annuity payment.

## Mutual Funds: Safe SWP adjusted for inflation, 2026-11-25

- User flagged the ₹8,814/mo figure above as "too high" - correctly:
  that number (≈9.6%/year of the portfolio) came from projecting a
  10% *nominal* XIRR flat for 56 years with no inflation at all, which
  overstates how much can really be withdrawn. Fixed by converting the
  nominal XIRR to a **real** (inflation-adjusted) rate via the Fisher
  equation before amortizing: `realRatePct = (1+nominal)/(1+inflation) - 1`,
  assuming 6% long-run inflation (an India CPI ballpark, not user-set -
  a reasonable follow-up if they want it configurable).
  New `realRatePct`, exported and unit-tested directly against a
  hand-solved Fisher-equation value.
- Re-ran the same ₹11,00,000-at-10%-XIRR scenario: now **₹4,278/mo**
  (≈4.24%/year) - sensibly close to the classic "4% rule" ballpark,
  instead of the previous ~9.6%/year. Verified against hand arithmetic
  (real rate ≈3.77%, monthly ≈0.309%, 672 months) to the rupee.
- Caught and fixed a bug in my own test while making this change: one
  new test used 2016→2017 (2016 is a leap year, 366 days) expecting a
  flat 6% XIRR from a clean 1.06x return - the Actual/365 day-count
  correctly solves that to ~5.983%, not 6%, since the period isn't
  exactly 365 days. Not a solver bug; fixed by using a non-leap span
  (2021→2022) in the test instead.

## Mutual Funds: List/Grid view toggle for years, 2026-11-25

- Requested directly: the collapsed year list ("row wise") felt plain;
  asked for a grid/square alternative. Added a List/Grid toggle above
  the years (persisted in localStorage, same pattern as the sidebar's
  collapse preference - a look preference, not data, so it's fine to
  live client-side only).
- List is the existing stacked `<details>` per year, unchanged. Grid
  (`YearGrid.tsx`) shows square year tiles (year, entry count, Added,
  year-end value) in a responsive grid; clicking one selects it
  (gold highlight) and its month-by-month table renders in one shared
  panel below the grid, reusing `YearRows` (now exported from
  `YearSection.tsx`) so the two views share identical table logic
  rather than duplicating it.
- Verified live, desktop and mobile: switching views, clicking
  different year tiles, and that the List/Grid choice survives a page
  reload.

## Mutual Funds: "Total Added" column (gross, distinct from Valuation), 2026-11-25

- Requested directly: "Valuation" (net of withdrawals) wasn't enough -
  user wanted to see their own cumulative contribution regardless of
  any withdrawal taken out later.
- Added `cumulativeAdded` to `MutualFundEntryView`: a running sum of
  `amount_added` only, never reduced by `withdrawal` - "how much of my
  own money have I put in, in total," independent of what's since come
  out. Sits in the table as "Total Added," right after "Added" and
  before "Valuation."
- Verified with a withdrawal example: ₹10,000 + ₹5,000 added across two
  months, ₹3,000 withdrawn in month 2 → Total Added = ₹15,000 (gross),
  Valuation = ₹12,000 (net). Unit-tested directly; confirmed live via
  the rendered table.

## Mutual Funds: sticky Overview row while scrolling, 2026-11-25

- Requested directly: while scrolling down through the months, the
  summary stats (Total invested, Current value, Gain, XIRR, etc.)
  disappeared off the top - wanted them pinned in view at all times.
  Made the Overview card `position: sticky; top: 0`.
- Hit a real layout bug along the way: the page's content wrapper
  (`app/(app)/layout.tsx`) had `overflow-x-hidden` with no explicit
  `overflow-y`. Per the CSS overflow spec, when one axis is non-visible
  and the other isn't set, the browser silently forces the other axis
  to `auto` - which makes that wrapper (not the real scrolling
  viewport) the sticky positioning context. Since the wrapper's own
  height always matches its content (never actually scrolls), the
  sticky element inside it never got a scroll delta to react to, so it
  just scrolled away with the rest of the page instead of sticking.
  Fixed by switching both axes to `overflow-x-clip overflow-y-clip`:
  `clip` is a non-scrolling value, so neither axis gets silently
  promoted to `auto`, and the real document scroll stays in charge.
- This was a page-wide layout fix, not just a Mutual Funds one - any
  future `position: sticky` anywhere in the app now behaves correctly
  against the real viewport. Re-checked the Sectors page (which has a
  wide, horizontally-scrollable table) to confirm `overflow-x` still
  behaves the same as before (no stray horizontal scrollbar).
- Verified live (Playwright): expanded every year, scrolled to the very
  bottom on both desktop (1280px) and mobile (390px) - the Overview
  card stays pinned at the top of the viewport the whole time, with a
  shadow separating it from the month rows scrolling underneath.

## Mutual Funds: renamed column labels, 2026-11-25

- Requested directly: "Added" -> "SIP Amount", "Total Added" -> "Invested"
  in the month-by-month table. Display text only - no change to the
  underlying fields (`amount_added`, `cumulativeAdded`) or any math.

## Mutual Funds: XIRR shown in Grid view, 2026-11-25

- Requested directly: the Grid view's year tiles and detail panel didn't
  show XIRR - wanted "that year return" visible there too.
- Added `yearEndXirrPct` to `MutualFundYearGroup`: the since-inception
  XIRR as of that year's last entry (same number already shown in the
  table's XIRR column for that month - not a separate "calendar year
  only" rate, kept consistent with the "since-inception is enough"
  call made earlier in this project). Unit-tested directly.
- Shown in two places in `YearGrid.tsx`: a fourth stat line inside each
  year tile ("XIRR -98.5%" etc., colored green/red), and a summary line
  below the month-by-month table in the detail panel ("2026 XIRR
  (since inception, as of year-end): -98.5%").
- Verified live: both figures for the same year match each other and
  match that year's last-row XIRR in the table.

## Mutual Funds: allow negative SIP Amount, with an auto comment prompt, 2026-11-25

- Requested directly: allow entering a negative value in the SIP
  Amount column (a correction/reversal from the AMC, say), highlight it
  in red, and automatically offer a small "i" button to enter and save
  a comment explaining it.
- Removed the `min="0"` restriction on amount_added in both the Add
  entry modal and the inline Edit form - the backend already accepted
  negative amounts (no change needed there; the sign convention in
  `lib/mutual-fund-stats.ts` already treats a negative amount_added
  correctly - it reduces both cumulativeAdded and cumulativeInvested,
  and flips the XIRR cash-flow sign the same way a withdrawal does,
  since a negative contribution is economically identical to money
  coming back out). Added a test locking this in.
- New `negative_amount_note` column on `mutual_fund_entries` (migration
  0006) - separate from the general Notes column, since this is
  specifically "why is this one negative," not a general comment.
- New shared `NegativeAmountNoteButton` component: a small "i" badge
  that appears automatically next to the SIP Amount figure whenever
  it's negative (in the Add modal, the Edit form, and the saved-row
  table cell), opening a tiny popover to type and save a comment. Badge
  turns gold once a comment exists, so it's visible at a glance which
  negative months still need an explanation.
- Verified live: typed -2000 in the Add modal, the "i" button appeared
  immediately, saved "NAV correction from the AMC," and confirmed it
  shows up in the saved table row in red with the gold "has a note"
  badge, text persisted correctly.

## Mutual Funds: page subtitle, 2026-11-25

- Requested directly: replaced the subtitle "Your own manual monthly
  tracker - replaces the spreadsheet" with "Aiming for 50 Crore Mutual
  Fund Portfolio" - a personal goal headline instead of a description
  of the feature.

## Mutual Funds: Grid view no longer auto-opens a year, 2026-11-25

- Requested directly: Grid view used to default to the most recent
  year's month-by-month table already open underneath the tiles -
  wanted it closed until a tile is clicked, matching List view's
  collapsed-by-default feel.
- `YearGrid.tsx`: `selectedYear` now starts `null` instead of the most
  recent year, so no table shows until a tile is clicked. Also made
  clicking an already-selected tile close it again (toggle), instead
  of being stuck open once chosen.
- Verified live: switching to Grid view shows zero tables; clicking a
  year tile opens its table; clicking that same tile again closes it;
  clicking a different tile switches to that year.

## Mutual Funds: split a month's addition into SIP / Lumpsum / STP / Other, 2026-11-25

- Requested directly: real contributions are a mix of SIP, lumpsum and
  STP in the same month, and forcing them into one number made
  accurate entry hard. Asked for all the input options to be opened up,
  with the app doing the sum correctly. (Asked the user, and they chose
  keeping one combined "Added" column in the table with the breakdown
  on hover, over always-visible SIP/Lumpsum/STP columns.)
- New columns on `mutual_fund_entries` (migration 0007): `sip_amount`,
  `lumpsum_amount`, `stp_amount`, `other_amount` - all nullable.
  `amount_added` itself is unchanged in meaning (still what every stat
  reads), but is now always *computed* as the sum of these four,
  recomputed server-side from whichever ones the request sends -
  never trusted as a client-sent total, so it can't drift from the
  parts. "Other" is a deliberate catch-all for anything that isn't
  SIP/lumpsum/STP (dividend reinvestment, a bonus-unit credit, etc.).
- Add entry and Edit now show four separate number inputs (SIP,
  Lumpsum, STP, Other) instead of one, each independently able to go
  negative (a correction in just one category), with a live computed
  total and the existing negative-amount-note prompt wired to that
  total rather than to a single field.
- An entry from before this migration has all four columns null -
  never guessed how its one historical amount_added split up; editing
  one parks its whole existing total under "Other" (SIP/Lumpsum/STP
  start at 0), so the total is preserved exactly and nothing is
  invented.
- Table: renamed the "SIP Amount" column back to "Added" (it's no
  longer purely SIP), and a classified month's figure gets a dotted
  underline - hover it to see "SIP ₹X · Lumpsum ₹Y · STP ₹Z · Other ₹W".
  An unclassified (legacy) entry shows no underline/tooltip, since
  there's nothing to show.
- Verified live: entered SIP 5000 + Lumpsum 20000 + STP 3000 + Other
  -1000, live preview showed ₹27,000, saved and confirmed the table
  cell reads ₹27,000 with that exact breakdown on hover; edited a
  pre-existing (legacy) ₹7,000 entry and confirmed its edit form showed
  SIP/Lumpsum/STP = 0 and Other = 7000.

## Mutual Funds: visible labels on the Edit row's breakdown fields, 2026-11-25

- Reported directly: in the inline Edit row, the SIP/Lumpsum/STP/Other
  fields only had placeholder text, which disappears once prefilled
  with a value - so editing an already-filled-in month, you couldn't
  tell which box was which.
- Replaced `placeholder`/`aria-label` with a real, always-visible
  `<label>` above each input (same pattern the Add entry modal already
  used) - the text stays put no matter what's typed in the box.

## Performance review: slow tab/page loading, 2026-11-25

Ran a full audit (measured live with Playwright against a production
build, not guessed) to find why navigation felt slow. Fixed the real
causes found, in order of actual measured impact:

- **The big one**: every page's Sidebar renders all 9 nav tabs, always
  visible, and Next.js's `<Link>` prefetches by default when a link is
  in the viewport - so just sitting on the Dashboard was silently
  triggering a full background server-render of every other tab,
  including Breakouts/Pullbacks with 8 different grade/market filter
  variants (from the Dashboard's own "This week's triggers" quick-links,
  `TriggersCard.tsx`), re-running each one's entire data fetch
  (including live Yahoo/Kite calls) for a page the user never clicked.
  Measured 32 background requests firing from one single Dashboard
  visit. Added `prefetch={false}` to the Sidebar's 9 tab links and
  `TriggersCard`'s 8 breakout/pullback quick-links - confirmed by
  re-measuring: 0 background tab-prefetch requests now, down from 32.
  Real clicks still navigate immediately; they just aren't silently
  pre-warmed anymore. (Left the Dashboard's own Prev/Next-week links
  alone - those stay on the same page and are genuinely likely to be
  clicked next.)
- Two of three Yahoo/Kite call sites had no caching, unlike
  `lib/regime.ts`'s market-regime light, which already had a proven
  1-hour TTL cache for exactly this reason. `lib/market-snapshot.ts`
  (Dashboard's index-level widget) and `lib/distribution-days.ts` made
  a live provider call on every single Dashboard render - and per the
  finding above, "every single Dashboard render" included background
  prefetches, multiplying the cost. Factored the TTL-cache pattern out
  into a small shared `lib/ttl-cache.ts` (unit-tested directly) and
  used it for both: 2 minutes for market snapshot quotes, 15 minutes
  for distribution-day counts (daily-bar data that doesn't change
  intraday anyway).
- Journal had a real N+1: `lib/journal-data.ts` called
  `getSymbolMapping` (one DB round trip) per open trade in a loop,
  of the exact kind `lib/db/symbol-map.ts`'s `listSymbolMappingsForTickers`
  was already built to fix for Breakouts/Pullbacks - Journal just hadn't
  been switched over to it. Now one batched lookup for every open
  trade's ticker instead of N sequential ones.
- `useMarketRegimes` (Sidebar and the Dashboard's RegimeCard both call
  it) fired two separate `/api/regime` requests for identical data on
  every Dashboard visit. Added a tiny client-side in-flight-request-dedup
  + 60s cache in `lib/use-regime.ts` - verified live: exactly 1 request
  fires now even though both components mount.
- Confirmed NOT a problem, worth recording so it isn't re-investigated:
  the Supabase client is already a memoized singleton, every page's
  independent data calls already use `Promise.all` (not sequential
  awaits), `force-dynamic` only appears on API routes (correctly), and
  the one heavy client dependency (`lightweight-charts`) is already
  lazy-loaded. Not touched.
- Measured, full tab sweep after the fixes (production build, cold
  dev-store): every tab loads in 570-950ms with nothing broken.

## Mutual Funds: Overview stats no longer overlap when a percentage is huge, 2026-11-25

- Reported directly: when a stat's percentage (e.g. "Overall gain"'s
  (+X%)) grows wide enough, it was spilling out of its own grid cell
  and visually colliding with the neighboring stat's label/value.
- Root cause: a CSS Grid/Flexbox classic - a grid or flex item's
  default `min-width: auto` lets it grow past its own column to fit
  its content, instead of respecting the column's width. None of the
  Overview card's 6 stat cells had `min-w-0` set, so a long enough
  number/percentage just overflowed into whatever was next to it.
- Fixed in `MutualFundDashboard.tsx`: every stat cell now has
  `min-w-0`, and the two cells that pair an amount with a parenthetical
  percentage (Overall gain, and the "vs last month"/"vs same month
  last year" lines) wrap the percentage onto its own line first
  (flex-wrap) and, only if it's still too wide even alone on a line,
  truncate it with an ellipsis rather than overflow - the full value is
  always still available via a hover tooltip. The primary rupee amount
  itself is never truncated, only the secondary percentage.
- Verified with a deliberately extreme case (a tiny invested base next
  to a huge current value, producing a 4999999900% swing): confirmed,
  programmatically (bounding-box overlap check) and visually (desktop +
  mobile screenshots), that nothing spills into a neighboring stat
  anymore.

## Mutual Funds: fixed "Valuation" showing the same figure as "Invested", 2026-11-25

- Reported directly: "Invested" and "Valuation" columns were showing
  the same value everywhere.
- Real bug, not just confusing naming: "Valuation" was wired to
  `cumulativeInvested` (net cumulative contributions, after
  withdrawals) instead of `entry.current_value` (the actual portfolio
  value the user enters each month). Without a withdrawal, net
  cumulative contributions trivially equals gross cumulative
  contributions - which is exactly what "Invested" already shows - so
  the two columns were bound to look identical for anyone who's never
  used the Withdrawn field.
- Confirmed by cross-checking the Grid view's year tiles, whose "Value"
  figure (`yearEndValue`) was already correctly wired to
  `entry.current_value` - the per-month table's "Valuation" column was
  the inconsistent one.
- Fixed: "Valuation" now shows `entry.current_value` directly, with a
  tooltip ("This month's actual portfolio value, as you entered it").
  `cumulativeInvested` is untouched and still powers the Dashboard's
  "Total invested" stat and all the gain/XIRR math - only where it was
  being displayed changed.
- Verified live: Jan 2026 (added ₹10,000, current_value ₹10,500) and
  Feb 2026 (added another ₹10,000, current_value ₹25,000) now show
  Invested ₹10,000/₹20,000 next to Valuation ₹10,500/₹25,000 - visibly
  different, as expected.

## Mutual Funds: reordered Overview stats, 2026-11-25

- Requested directly: show "Current value" before "Total invested" in
  the Overview row (previously the other way around). Display-order
  only, no change to either figure's math.

## Mutual Funds: Safe SWP switched to the classic 4% rule, 2026-11-25

- User flagged that the age-90-depletion model didn't match how they
  actually think about SWP. Asked directly, and confirmed: the classic
  "4% rule" (Bengen/Trinity study) - 4% of the portfolio's CURRENT value
  per year, recalculated fresh every month - not a one-time amortization
  plan solved for a target age.
- Simplified `computeSafeSwpMonthly` to `currentValue * 0.04 / 12`.
  Removed `realRatePct`, `amortizedPayment`, `monthsUntilTargetAge`,
  `SWP_TARGET_AGE`, `ASSUMED_INFLATION_PCT`, and the `birthYear`
  parameter on `buildMutualFundView` - none of them are needed anymore.
  `safeSwpMonthly` is now a plain `number`, never null (there's no
  longer a "missing birth year" or "already past target age" case to
  guard against).
- Removed the birth-year warning banner from the Mutual Funds page and
  the now-pointless `getUserSettings` call there. Left the birth_year
  setting itself in Settings (don't want to silently drop a value the
  user already entered) but updated its description to say plainly
  that nothing currently uses it.
- Verified live: a single Jan 2026 entry of ₹12,00,000 added and valued
  shows Safe SWP = ₹4,000/mo (exactly 4% ÷ 12), with no birth-year
  dependency and no warning banner.

## Mutual Funds: two-column Overview with a wealth growth chart, 2026-11-25

- Requested directly: split the Overview into two columns - stats on
  one side, a "wealth growing over time" chart on the other. Also
  asked to surface Safe SWP as a headline Overview stat too (confirmed,
  after checking: same 4%-rule figure as the table, not a different
  model - the earlier age-90 question was about the table's column,
  this is just showing that same number in one more place).
- New `WealthGrowthChart.tsx` (client, `lightweight-charts` - same
  library and dark-theme color convention as
  `components/breakouts/WeeklyChart.tsx`): two lines across every month
  on record - portfolio value (gold) and cumulative invested (gray).
  Lazy-loaded via a small `WealthGrowthChartLazy.tsx` wrapper
  (`next/dynamic`, `ssr: false`) so `lightweight-charts`' weight is
  only downloaded by someone who actually opens Mutual Funds, same
  reasoning as the existing Breakouts side panel.
- `MutualFundDashboard` now also takes `rows` (not just `dashboard`) to
  build the chart's per-month series; `buildMutualFundView`'s
  `dashboard` gained `safeSwpMonthly` (the latest row's figure, null
  only when there are no entries yet).
- Verified live, desktop and mobile: 6 months of data show the gold
  value line pulling away from the gray invested line as the portfolio
  grows; Safe SWP in the Overview matches the table's own figure
  exactly (₹233/mo for a ₹70,000 portfolio = 70,000 × 4% ÷ 12); layout
  stacks to one column on mobile.

## Mutual Funds: removed the TradingView attribution logo from the wealth chart, 2026-11-25

- Requested directly: `lightweight-charts` (made by TradingView) shows
  a small attribution logo/link in the corner of every chart by
  default. Disabled it (`layout.attributionLogo: false`) on the Mutual
  Funds wealth growth chart specifically, per what was asked - left
  `components/breakouts/WeeklyChart.tsx` untouched since that wasn't
  part of the request.
- Note for the record: the library's licence asks for either this logo
  or an equivalent attribution link elsewhere on the site - not
  something this private, single-household app needs to worry about,
  but worth knowing if `lightweight-charts` is ever used somewhere
  more public.

## NPS: full structural clone of the Mutual Funds tracker, 2026-11-25

- Requested directly: "the exact same thing which I made for mutual
  fund but this time for NPS." Built a complete, 1:1 structural clone,
  not a simplified version - every design decision Mutual Funds
  accumulated over this project (the SIP/Lumpsum/STP/Other breakdown,
  negative-amount-note prompt, rolling since-inception XIRR, Valuation
  vs Invested distinction, the classic-4%-rule Safe SWP, the two-column
  Overview with a wealth growth chart, List/Grid toggle starting
  collapsed) carries over unchanged, just renamed.
- New table `nps_entries` (migration 0008) - since this is a brand new
  table with no existing production data, it ships with the complete
  final column set in one migration, instead of replaying the 7
  incremental migrations mutual_fund_entries needed to get there.
- Two refactors made along the way, both because the code being cloned
  turned out to have nothing fund-specific about it:
  - `NegativeAmountNoteButton` moved from `components/mutual-funds/` to
    a shared `components/NegativeAmountNoteButton.tsx` - it was already
    fully generic (just "negative amount, add a comment"), so NPS
    imports the same component instead of a duplicate.
  - `monthLabel`/`shiftMonth` extracted from `lib/mutual-fund-stats.ts`
    into a shared `lib/month-utils.ts` (tests moved to
    `lib/month-utils.test.ts`) - plain "yyyy-mm-01" string helpers with
    nothing mutual-fund-specific either. `lib/mutual-fund-stats.ts`
    re-exports both names so none of its existing importers needed to
    change.
  - The wealth-growth chart (`WealthGrowthChart`/`WealthGrowthChartLazy`)
    was deliberately NOT shared - out of scope for this clone, kept as
    a parallel copy under `components/nps/`.
- New files: `lib/nps-stats.ts` (+ tests), `lib/db/nps.ts` (+ tests),
  `app/api/nps/route.ts` + `[id]/route.ts`, `components/nps/*`,
  `app/(app)/nps/page.tsx`, an NPS sidebar entry (with `prefetch={false}`,
  matching every other nav link) and a new landmark-style `NpsIcon`.
- The page's subtitle ("Your NPS portfolio, tracked month by month") is
  a neutral placeholder - Mutual Funds' "Aiming for 50 Crore..." was a
  personal goal told to me specifically for that feature; nothing
  equivalent was said for NPS, so nothing was invented.
- Verified live: added 3 months with a SIP+Lumpsum breakdown, confirmed
  it sums correctly into Added; confirmed Invested (gross) vs Valuation
  (actual entered value) differ correctly; confirmed XIRR is rolling by
  checking an earlier month's XIRR is unaffected by a later month being
  added (point-in-time); confirmed Safe SWP matches 4% of current value
  exactly; confirmed the negative-amount "i" button appears and its
  comment persists to the saved row; confirmed Grid view starts fully
  collapsed and toggles open/closed on tile click; confirmed the wealth
  chart renders with no TradingView attribution logo. 317/317 tests
  pass (30 new), build clean.

## Mutual Funds: Self/Wife/Son/Daughter family-member tree, 2026-11-25

- Requested directly: a tree hierarchy in the sidebar under Mutual
  Funds, putting the existing data under "Self" and allowing entries
  for other family members. Clarified two things first: this is
  Mutual Funds only (not NPS, a separate exact clone built earlier
  today - untouched by this), and adding members is fully open - no
  preset Wife/Son/Daughter names, the user types whatever they want.
- New `mutual_fund_profiles` table (migration 0009): id, user_id, name.
  `mutual_fund_entries` gets a `profile_id` FK, and the old
  `unique (user_id, month)` constraint becomes
  `unique (user_id, profile_id, month)` - the same calendar month can
  now have one entry per profile, not just one per user. Every existing
  user's real entries are backfilled to a "Self" profile created for
  them - nothing dropped or orphaned.
- Sidebar: "Mutual Funds" is now a non-navigating expandable parent row
  (click toggles open/closed, auto-expands when already on a Mutual
  Funds page); its children are real links to
  `/mutual-funds?profile=<id>`, one per profile, plus a "+ Add" row
  that reveals an inline name field - submitting creates the profile
  and navigates straight to it. The active profile gets the same
  gold-wash highlight as any other active nav item. Every link kept
  `prefetch={false}` (DECISIONS.md's earlier Sidebar performance fix).
- `app/(app)/mutual-funds/page.tsx` resolves the active profile from
  `?profile=`, falling back to (and auto-creating, on a brand first
  visit) the user's "Self" profile. The page header shows which
  profile you're viewing once there's more than one.
- Caught and fixed a real bug while verifying live: the shared layout
  fetches the profile list for the sidebar independently of (in
  parallel with) the page's own "ensure Self exists" call - on a truly
  first-ever visit (no profiles yet at all), the sidebar tree could
  render with no "Self" link until the next navigation. Fixed with a
  `listMutualFundProfilesEnsuringSelf` that ensures-then-lists, so the
  very first page load is never missing "Self".
- Verified live (not just by re-reading code): seeded Self with a Jan
  2026 entry, added a new "Wife" profile via the sidebar's "+ Add",
  confirmed Wife starts as a clean "No entries yet" with NO visibility
  into Self's Jan 2026 data; added a Feb 2026 entry under Wife and
  confirmed Self's own view shows Jan 2026 only, never Wife's Feb 2026
  - checked via each profile's actually-rendered visible text, in both
  directions. Confirmed the first-visit fix directly: a brand-new
  store's very first `/mutual-funds` load now shows "Self" in the
  sidebar immediately, no reload needed. 327/327 tests pass (10 new),
  build clean, screenshots taken desktop and mobile.

## New "My Long Term Holding" sidebar category wrapping NPS + Mutual Funds, 2026-11-25

- Requested directly: a renameable, collapsible category in the
  sidebar grouping NPS and Mutual Funds together.
- New per-user setting `nav_long_term_label` (migration 0010, default
  "My Long Term Holding") - a pure cosmetic nav label, not tied to
  either feature's own data. Renamed via a small pencil icon next to
  the category header: click it, type a new name, Enter or click away
  to save (POSTs to `/api/settings/nav-long-term-label`).
  Optimistically updates, then confirms via the server.
- Sidebar structure: "My Long Term Holding" is now a non-navigating
  expandable parent (same toggle pattern as "Mutual Funds" itself),
  auto-expanding when the current page is `/nps` or `/mutual-funds`.
  Its children are the NPS link and the existing Mutual Funds tree
  (Self/Wife/etc.) nested one level deeper - so there are now two
  levels of nesting when you're actually on a Mutual Funds page.
  Visiting NPS expands the category but leaves the Mutual Funds
  sub-tree collapsed (it only auto-expands on its own pages) - you see
  both category members without needing to see Self/Wife/etc. while
  looking at NPS.
- New `LongTermHoldingIcon` and `PencilIcon` in `components/icons.tsx`,
  matching the existing inline-SVG style exactly.
- Verified live: category defaults to "My Long Term Holding" with NPS
  and Mutual Funds nested under it; renamed it to "Retirement Corpus"
  via the pencil icon and confirmed the new name survives a page
  reload (persisted server-side, not just client state); confirmed the
  tree auto-expands correctly on both `/nps` and `/mutual-funds`.
  331/331 tests pass (4 new), build clean, screenshots taken desktop
  and mobile.

## Sidebar correction: flat "Investment" section, not a collapsible category, 2026-11-26

- The user flagged the previous "My Long Term Holding" collapsible
  category (chevron, rename, nesting) as "not what i wanted... like
  hierarchy" and attached a hand-drawn sketch: a plain section label
  ("Investment") sandwiched between two divider lines, with "mutual
  fund" and "NPS" listed flatly underneath - no further indentation, no
  expand/collapse arrow on the label itself.
- Clarified one open question the sketch didn't resolve either way:
  whether "Mutual fund" should also become a flat link (moving the
  Self/Wife/Son/Daughter switcher into the page itself). Confirmed:
  keep Mutual Funds expandable in the sidebar exactly as it already
  works - only the OUTER wrapper was the problem, not that one.
- Replaced `LongTermHoldingCategory` (collapsible, click-to-toggle)
  with `InvestmentSectionLabel`: a plain, non-clickable heading between
  two `border-t` rules, still renameable via the same small pencil icon
  and the same `nav_long_term_label` setting - just no longer a tree
  node. "Mutual Funds" (still its own expandable tree) and "NPS" (a
  flat link) now sit as ordinary siblings in the nav list, not nested
  inside anything.
- Changed the setting's default text from "My Long Term Holding" to
  "Investment" (matching the sketch) - migration 0011 updates the
  column default and any row still on the old default, additive rather
  than editing the already-pushed 0010.
- Verified live against the sketch directly: Journal, divider,
  "INVESTMENT" (with pencil), divider, "Mutual Funds" (still expands to
  Self / + Add on click), "NPS" - confirmed on desktop and mobile.
  331/331 tests pass, build clean.

## Mutual Funds: Rolling CAGR (1Y/3Y/5Y), 2026-11-26

- One of six "make Mutual Funds more powerful" ideas the user approved
  ("Build all") - this entry covers Rolling CAGR only; the other
  approved items are tracked and shipped separately.
- Three new trailing-period return figures per row - `cagr1y`,
  `cagr3y`, `cagr5y` - alongside the existing since-inception XIRR.
  Deliberately NOT a naive slice of the last N years' contribution
  flows: that would make money already sitting in the portfolio before
  the window invisible to the calculation, even though it kept
  compounding right alongside everything else. Instead, for a row at
  month M and a window of N years: find the entry for EXACTLY month
  (M − N years) - if there isn't one (a gap, or less than N years of
  history), the figure is `null`, same "never approximate to whatever
  entry happens to be close" convention `vsLastMonth`/`vsLastYear`
  already use via `shiftMonth` + an exact-month map lookup. That
  month's own `current_value` becomes a single starting outflow, as if
  a lump sum equal to the portfolio's value back then were invested on
  that date. Every contribution/withdrawal flow strictly after that
  month through month M is added on top, and month M's own
  `current_value` is the terminal inflow (same day as the last
  contribution flow, matching the since-inception XIRR's own
  convention). Solved via the existing `computeXirr` (`lib/xirr.ts`) -
  no second solver.
- New exported pure helper: `computeTrailingCagr(entries, targetMonth,
  years)` in `lib/mutual-fund-stats.ts`. Unit tests cover: a clean
  lump-sum-plus-growth case (hand-verifiable exactly 10%, same shape as
  the existing "exactly 10% XIRR" test); the null case when there's no
  entry exactly N years back; and a constructed scenario proving this
  is NOT naive flow-slicing - a 500000 lump sum already in the
  portfolio a year before the target, plus 12 months of a 10000 SIP on
  top, ending at a value reflecting ~0% real gain. The correct,
  lump-sum-anchored calculation reports a sane ~0% return; a
  deliberately naive slice that only sees the window's own 120000 of
  contributions against the same terminal value reports a wildly
  overstated 100%+ "return" - the test asserts the correct figure stays
  sane and the two disagree by over 100 percentage points.
- Surfaced as a single compact "CAGR (1Y/3Y/5Y)" column in the YearRows
  table (shared by both List and Grid views), immediately after XIRR -
  three stacked figures per cell, each green/red by sign or "—" when
  null, with a tooltip explaining the null case. `colSpan` on the
  inline edit-row bumped from 13 to 14 for the new column.
- Judgment calls: (1) combined the three figures into one column rather
  than three separate ones, to avoid growing the already-wide table
  further; column count work was identical either way for `colSpan`
  purposes. (2) `computeTrailingCagr` takes the raw entries array and
  does its own sort/month-map lookup internally (rather than reusing
  the view-builder's already-sorted array and map) so it stays a
  small, independently testable pure function with the exact shape of
  precedent used elsewhere in this file - it's called 3x per row,
  acceptable for a personal tracker's scale (at most a few hundred
  months), not worth optimizing further.
- Verified live: seeded 11 consecutive months from a fresh dev server -
  every row's 1Y figure correctly stayed "—" (not enough history).
  Added a 12th month exactly 12 calendar months after the first -
  confirmed its 1Y figure populated correctly (+21.6% for the seeded
  growth numbers) while 3Y/5Y stayed "—" (correctly still insufficient
  history for those windows). Screenshot taken. 336/336 tests pass (8
  new), `tsc`/`eslint` clean, build clean.

## Mutual Funds: goal tracking (target corpus + progress + projected time-to-goal), 2026-11-26

- Another of the six approved "make Mutual Funds more powerful"
  ideas ("Build all") - this entry covers goal tracking only, shipped
  as its own commit separate from Rolling CAGR.
- New nullable `goal_amount numeric` column on `mutual_fund_profiles`
  (migration 0012 - checked the migrations folder first; 0011 was the
  highest already applied). Per-profile, not per-user: "Self" and
  "Wife" can each aim for a different target corpus. New setter
  `setMutualFundProfileGoal(userId, profileId, goalAmount)` in
  `lib/db/mutual-fund-profiles.ts`, mirroring
  `createMutualFundProfile`'s Supabase-vs-local-store branching exactly,
  and a small JSON POST route,
  `app/api/mutual-fund-profiles/[id]/goal/route.ts`, mirroring
  `app/api/settings/nav-long-term-label/route.ts`'s shape (session
  check, validate, call setter, return the updated row).
  `goal_amount: null` means "no goal set yet" - a real, distinct state
  from "goal is zero."
- Progress and a projected time-to-goal are shown in the Overview the
  moment a profile has a goal set. The projection is deliberately the
  most conservative one that doesn't require guessing anything about
  the future: it assumes the portfolio's own latest since-inception
  XIRR holds steady, and makes NO assumption about future
  contributions continuing - if the user keeps contributing, the real
  time-to-goal will only be shorter than this. Formula (also written
  into a code comment above `computeGoalProjection` in
  `lib/mutual-fund-stats.ts`, matching the Safe SWP comment's rigor):
  convert the annualized XIRR to an equivalent monthly compounding
  rate, `monthlyRate = (1 + xirrPct/100)^(1/12) - 1`, then solve
  `currentValue * (1 + monthlyRate)^months = goalAmount` for `months`:
  `months = ln(goalAmount / currentValue) / ln(1 + monthlyRate)`.
  Every case that isn't a clean forward-looking projection gets its
  own explicit state instead of a guessed number (same "never
  approximate" philosophy as the CAGR figures and
  `vsLastMonth`/`vsLastYear`): already past the goal ("Goal reached."),
  no since-inception XIRR yet ("Not enough history yet..."), or a
  zero/negative monthly rate implied by the XIRR ("doesn't project
  forward growth..."). Unit-tested directly, including a
  hand-verifiable case constructed so the expected answer is exactly
  70 months by the closed-form formula's own construction (a monthly
  rate of exactly 1%, run for exactly 70 months).
  - When no goal is set, the Overview shows an inline "Set a target
    corpus" input + Save button directly - no separate Settings
    round-trip. Once set, it shows a progress bar (gold, turning green
    at 100%+), the progress percentage, the projected timeline text,
    and a small "Edit" link that reopens the same inline input
    pre-filled with the current goal.
- Judgment calls: (1) the goal-amount API route rejects 0 and negative
  values as invalid (a goal must be a positive target) but allows
  clearing it back to `null` via a separate code path
  (`goal_amount: null` in the request body) - the user never asked
  about 0/negative, but a zero or negative "target corpus" isn't a
  sensible goal to project against. (2) No separate "Clear goal"
  button was added in the UI - "Edit" reopens the input, and the user
  can set a new value; a dedicated clear button was left out as
  unnecessary surface area, since nothing in the brief asked for one
  and the API already supports it for a future UI pass if wanted.
  (3) `MutualFundDashboard.tsx` became a client component
  (`"use client"`) to support the inline save/edit interaction -
  consistent with `WealthGrowthChartLazy`, already a client component
  nested in the same tree.
- Verified live: confirmed the empty "Set a target corpus" state with
  no goal set; set a goal of ₹5,00,000 with only one month of history
  (no XIRR yet) and confirmed "Not enough history yet to project a
  timeline."; added a second month a year later (50% growth, so XIRR
  +50%) and confirmed progress showed exactly 30.0% (₹1,50,000 /
  ₹5,00,000) with a sane projected timeline; edited the goal down to
  ₹1,00,000 (already below current value) and confirmed "Goal
  reached."; cleared the goal via the API and confirmed the page
  returns to the empty "Set a target corpus" state. Screenshots taken.
  344/344 tests pass (9 new), `tsc`/`eslint` clean, build clean.

**Migration to run in Supabase's SQL editor:**

```sql
alter table public.mutual_fund_profiles
  add column if not exists goal_amount numeric;
```

## 2026-11-26: Benchmark overlay on the Mutual Funds wealth growth chart

- Added a third, dashed-blue line to the Overview's wealth growth chart
  (`components/mutual-funds/WealthGrowthChart.tsx`) showing how the
  exact same monthly cash flows would have grown in the Nifty 50
  instead - an apples-to-apples "did I beat the index" comparison, not
  a naive ratio-scale of invested amounts.
- Methodology (`computeBenchmarkSeries`, `lib/mutual-fund-stats.ts`):
  each month's net flow (`amount_added - withdrawal`, same sign
  convention as `cumulativeInvested`) "buys" `netFlow / indexLevel`
  benchmark units at that month's index level; the running unit holding
  is valued at each month's own level. A month outside the index
  table's coverage is simply omitted (null) rather than approximated -
  and once a month with a real (non-zero) flow falls outside coverage,
  every later month is null too, since the running unit count can no
  longer be a faithful simulation from that point on.
- Benchmark data source (`lib/benchmark-index-data.ts`): this app has
  no live market-data provider wired for mutual funds at all (it's a
  private, manual-entry tracker), so adding one just for a comparison
  line wasn't justified. Instead, a static monthly Nifty 50 level table
  (2014-12 through 2026-11) was built from a small set of anchor points
  sourced via WebSearch - year-end closes for 2015-2023 cross-checked
  against a public historical-close table, 2024/2025 levels from
  (unverified) recall, and three real 2026 closing levels found live -
  with every month between anchors **linearly interpolated**. This is
  explicitly approximate and documented as such in the file: it's a
  visual comparison, not a financial-grade feed, so a real month's
  volatility (a dip and recovery) will look smoother here than it
  actually was. If real precision is ever needed, this table should be
  replaced with an actual NSE/vendor download.
- Judgment calls: (1) the overlay is a static always-on third line
  (not toggle-able) - simpler, and the chart already has 3 distinct
  colors/styles (solid gold, solid gray, dashed blue) plus an updated
  legend line underneath it; a toggle can be added later if the line
  gets in the way. (2) `computeBenchmarkSeries` takes an injectable
  `lookupLevel` function (defaulting to the real table) specifically so
  tests can hand-verify the unit-purchase math against simple, round
  index levels instead of the real table's irregular values.
- Verified live: seeded 3 months of entries (Sep-Nov 2025, ₹10,000/mo,
  ending at ₹31,200), confirmed the chart renders 3 lines with the
  updated legend text, confirmed the dashed blue line tracks sensibly
  close to the gold line (both the real portfolio and the index were
  roughly flat over that window), then deleted the seeded entries.
  348/348 tests pass (15 new), `tsc`/`eslint` clean, `npm run build`
  clean. No DB migration needed (purely derived/static data).

## 2026-11-26: CSV import/export for Mutual Fund entries

- "Export CSV" (next to "+ Add entry") downloads the active profile's
  full entry history - one row per month, oldest first, columns
  matching the entry form plus the derived `amount_added` (never typed
  directly, same convention as everywhere else in this feature).
- "Import CSV" accepts a file in the same shape and bulk-creates
  entries for the active profile. A month that already has an entry is
  always **skipped, never overwritten** - re-importing the same export
  twice is a safe no-op, not a way to accidentally lose edits made
  since. The result summary reports exactly what happened: N created,
  which months were skipped (already existed) and why any row was
  rejected (bad month, unparseable number, negative withdrawal, etc.).
- A month appearing more than once **within the uploaded file** rejects
  the whole import up front (400, listing the duplicate months) rather
  than silently picking one occurrence - picking one would be
  discarding data with no way for the user to know which one won.
- The parsing/validation itself (`lib/mutual-fund-csv.ts`,
  `parseMutualFundCsv`) is a pure function with no I/O, so it's
  unit-tested directly; the new API route
  (`app/api/mutual-fund-entries/import/route.ts`) only wires it to the
  existing profile-ownership check and `upsertMutualFundEntry`.
  `amount_added` is recomputed from the breakdown columns exactly like
  `POST /api/mutual-funds` already does (never trusted from the file
  directly) - the file's own `amount_added` cell is only used as a
  fallback when none of sip/lumpsum/stp/other has a value, matching the
  "never classified" convention for pre-breakdown entries.
- A general-purpose quoted-CSV reader (`parseCsv`, handles embedded
  commas/quotes/newlines) was added to the existing `lib/csv.ts`
  alongside its pre-existing `parseTickerCsv`/`toCsv` (left untouched
  and reused for export, rather than writing a second CSV writer).
- Verified live: exported a seeded entry and confirmed the CSV's exact
  column/row shape; imported a 3-row file (1 new month -> created, 1
  month that already existed -> skipped and named, 1 row with an
  invalid current_value -> rejected and named with a reason) and
  confirmed the result summary and the page's entry list matched
  exactly; separately confirmed a file with the same month twice is
  rejected outright, naming the duplicate, with nothing imported.
  371/371 tests pass (29 new across `lib/csv.ts` and
  `lib/mutual-fund-csv.ts`), `tsc`/`eslint` clean, `npm run build`
  clean. No DB migration needed.

## 2026-11-26: Combined "Net Worth" view (Mutual Funds + NPS)

- New read-only page at `/net-worth` (`lib/net-worth-stats.ts`,
  `components/net-worth/NetWorthDashboard.tsx`): a consolidated Current
  value / Total invested / Overall gain / Combined XIRR across every
  Mutual Fund profile (every family member) plus NPS, a combined wealth
  growth chart, and a per-entity breakdown table. Pure aggregation of
  data the Mutual Funds and NPS trackers already compute - no new DB
  tables, no new entry forms.
- **Pooled XIRR, not an average of the individual XIRRs**: every
  entity's own contribution/withdrawal flows (at their own dates) go
  into one combined flow list, plus a single combined terminal flow -
  dated at the latest month ANY entity has an entry for, valued at the
  sum of every entity's own latest known `current_value` as of that
  month (forward-filled for an entity that hasn't been updated as
  recently - it still holds that value). `computeXirr` then solves one
  rate for the whole pooled set. Averaging each entity's own XIRR would
  have been wrong - it ignores how much capital and timing each stream
  actually represents (verified by a hand-built test: a 100%-return
  profile with 100k mixed with a flat 0%-return profile with 900k pools
  to exactly 10%, the capital-weighted truth, not the naive 50%
  average).
- **Combined wealth chart forward-fills, never zero-fills**: the chart
  is the union of every entity's months; for a month where one entity
  has no entry yet, that entity's last known invested/value carries
  forward rather than dropping to 0 (a profile that simply hasn't been
  updated this month still holds its prior value).
- Reused `WealthGrowthChartLazy` (the benchmark-overlay chart) rather
  than building a second chart component - the benchmark line is always
  passed `null` here (no single "Nifty equivalent" makes sense for a
  pooled, cross-entity series), which the existing component already
  renders as simply no blue line.
- `NetWorthDashboard` is a plain Server Component (no `"use client"`) -
  unlike `MutualFundDashboard`, this page has no inline interactive
  input, so it can render the client-boundary chart directly the same
  way the original pre-Goal-tracking design did.
- Nav: "Net Worth" placed as the first item under the "Investment"
  section label, above Mutual Funds and NPS (a summary of both, so it
  reads first).
- `lib/net-worth-stats.ts` depends on the *shape* `MutualFundDashboard`/
  `NpsDashboard`/their row views already share (both are structurally
  identical), not either concrete type - keeps this module decoupled
  from which tracker an entity actually came from.
- Verified live: seeded Self (Jan 1L in/1L value, Jun 0 in/1.05L value),
  Wife (Jan 50k in/48k value, no second month), NPS (Jan 20k in/20k
  value, May 0 in/21k value). Hand-checked every figure against the
  screen: combined current value 1,74,000 and invested 1,70,000 (exact
  sums), combined XIRR +5.7% (verified by hand: pooled flows -1,70,000
  at day 0 vs. +1,74,000 at day 152 solves to 5.75-5.8%, matching
  displayed); Self's own +12.4%, NPS's own +15.9%, and Wife's `—` (only
  one month, nothing to solve a rate from) all independently hand-
  verified against the XIRR formula and matched exactly. Forward-fill
  confirmed in the same run: Wife's and NPS's earlier values visibly
  carried through May/Jun in the combined chart rather than disappearing.
  380/380 tests pass (9 new in `lib/net-worth-stats.test.ts`),
  `tsc`/`eslint` clean, `npm run build` clean. No DB migration needed.
  Dev server and seeded local-store data cleaned up after verification.

## 2026-11-26 - Removed the Rolling CAGR (1Y/3Y/5Y) feature

The user tried it and didn't like it, with no further detail given -
removing it outright rather than tweaking it. Removed:
`computeTrailingCagr` and the `cagr1y`/`cagr3y`/`cagr5y` fields from
`lib/mutual-fund-stats.ts` (and their tests), and the "CAGR (1Y/3Y/5Y)"
column + `CagrFigure` component from `components/mutual-funds/
YearSection.tsx`. Goal tracking, the Nifty 50 benchmark overlay, CSV
import/export, and the Net Worth view are unrelated features and were
left untouched. Full suite green, `tsc`/`eslint`/`npm run build` clean
after removal.

## 2026-11-26 - Settings page redesign: categorized, premium shell

User: "The setting page need to be more professional, beautiful
premium and categorized beautifully and yet simple." Pure visual/
structural pass over `app/(app)/settings/page.tsx` - no form action,
API route, or piece of data changed; every control works exactly as
before.

Taxonomy chosen (10 existing sub-sections grouped into 4 categories,
each its own icon + title + one-line description above a single
`divide-y` card, rather than 10 identically-styled standalone boxes):
- **General** - Site name, Login page quotes, Personal (birth year).
  Identity/branding/preferences belong together; "Login page quotes"
  is about site content, same family as site name, not "market data"
  despite the word "quotes" overlapping with stock quotes elsewhere.
- **Market Data** - Unmapped symbols, Sector constituents (India) +
  its nested unresolved-sector-symbol sub-panel, Zerodha connection.
  Everything about resolving/connecting to price data sources.
- **Trading** - Strategy tags, Alert health. Journal-tagging and the
  TradingView webhook's own health are the day-to-day trading-ops
  surface, distinct from market-data plumbing.
- **Maintenance** - 2-year sector history backfill, Data downloads,
  Backup status. Occasional/admin operations, not everyday settings.

Other choices:
- A sticky, horizontally-scrollable category jump-nav (icon + label
  pills, anchor links) sits under the page header - a lightweight
  premium touch, not a tab system, so the page is still one plain
  scroll (per "yet simple").
- `QuotesManager`/`StrategyTagsManager` (separate client components)
  had only their *outer* shell changed - standalone bordered `<section>`
  + uppercase-muted `h2` became a plain `<div className="p-5">` + `h3`
  row to nest inside the new card language. Zero internal logic touched.
  `UnresolvedSectorSymbols` needed no change - it was already a nested
  fragment, not a standalone section.
- New `CategorySection`/`SettingRow` helper components added directly
  in `page.tsx` (not extracted to `components/`) since they're specific
  to this one page's layout.
- Verified live at both 1440px and 390px viewports: all 4 categories
  render, jump-nav scrolls to a section, the site-name save round-trips
  correctly (saved then restored), and a strategy tag can still be
  created and deleted - confirming the restyle didn't break any
  existing action. Zero console errors either viewport. Full suite
  (375/375), `tsc`/`eslint`/`npm run build` all clean. No DB migration.

## 2026-11-26 - "RS Rank History" column on the Sectors page

User showed a competitor's screenshot: a table column headed "RS RANK
HISTORY / 30→15→5→0", with 4 numbers per row connected by arrows,
color-coded low/mid/high, showing how a sector's relative-strength
percentile had trended over the last ~30 days. Explicitly asked for
this one feature only, and explicitly scoped it to sectors, not
industries.

- New pure module `lib/sector-rs-rank-history.ts`: for every sector,
  resolves the closest snapshot at-or-before each of 4 calendar-day
  checkpoints (30/15/5/0 days before the current week ending - reusing
  the existing tolerant "closest snapshot at or before" lookup pattern
  from `lib/sector-metrics.ts`, generalized from weeks to days), then
  runs each checkpoint's resolved mrs values through the existing
  `computeRsRatingPercentiles` (lib/rs-rating.ts) to get a 1-99
  percentile - a GENUINELY SEPARATE percentile pool per checkpoint
  (the market's RS distribution as it stood at that point in time),
  not one fixed "today's" pool reused four times. A sector with no
  resolved snapshot at or before a checkpoint gets null there, never an
  approximated value - same discipline as every other ranking function
  in this codebase.
- Sectors-only scoping follows the same precedent as
  `lib/sector-rotation.ts`'s own rotation matrix: the caller
  (`lib/sectors-page-data.ts`) filters `historyBySector` to
  `kind === "sector"` entries before calling the pure function, so
  industries never enter the percentile pool and never get a
  `rsRankHistory` (empty array, not null-filled - documented on the
  `SectorRow` type).
- UI (`components/sectors/SectorsTable.tsx`): a new "RS Rank History"
  column, 4 `Chip` pills per row connected by arrows, reusing the
  existing `Chip` component rather than inventing new pill markup.
  Hidden entirely (header and cells) when the US market's toggle is on
  "Industries"; always shown for India (which has no industries).
  Color tiers: percentile >= 67 green, <= 33 red, otherwise amber -
  the same "top/bottom third" idea as `RotationHeatmap`'s own
  `cellClass`, applied directly to the 1-99 percentile scale rather
  than a rank/N ratio. The competitor's screenshot used a middle
  "blue" tone this app's palette has no equivalent for; the existing
  amber/warn wash (already this app's "middle tier" color everywhere
  else - traded-value ratio, RotationHeatmap) stands in for it rather
  than inventing a new token.
- Verified live: seeded 6 weeks of US sector-board snapshots (3
  sectors + 1 industry) and 1 week of India data via the real webhook
  endpoint, then hand-verified every displayed percentile against the
  formula by hand (all matched exactly). Confirmed the column and its
  legend line disappear completely under the US Industries toggle,
  and that India (no toggle) always shows it, correctly rendering
  dashes for checkpoints with no history yet rather than a guess.
- 8 new tests (4 pure-function, 1 new integration test in
  `lib/sectors-page-data.test.ts` proving industries get `[]` while
  sectors get a populated 4-entry array). Full suite 380/380,
  `tsc`/`eslint`/`npm run build` all clean. No DB migration (pure
  derived data from existing sector_snapshots).

## 2026-11-27 - US Trading Capital tracker (USD return + FX-adjusted Real Return)

A new tracker for the user's US swing-trading capital: they deposit
money in INR, converted to USD, into a US brokerage account at various
times, and want to see an annualized return at year-end. Individual
trade records (entries/exits) were already fully covered by the
existing Journal/Trades/Performance pages (`market: "US"` on every
trade) - this is purely a new capital-account-level tracker, a leaner
sibling of Mutual Funds/NPS: no SIP/Lumpsum/STP breakdown, no
planned_amount, no Safe SWP, no goal tracking, no CAGR, no benchmark
overlay, no CSV import/export - none of those were asked for here.

- `us_trading_capital_entries` table (migration `0013`), one row per
  user per month: `amount_added`/`withdrawal` (USD, the real cash
  flows), `inr_amount`/`fx_rate` (the rupee amount and rate THAT
  MONTH's deposit converted at), `value_fx_rate` (the rate as of THAT
  MONTH's `current_value` snapshot - "today's rate"), `current_value`
  (USD). **Paste into Supabase's SQL editor:**
  ```sql
  create table us_trading_capital_entries (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    month date not null,
    amount_added numeric not null default 0,
    withdrawal numeric not null default 0,
    inr_amount numeric,
    fx_rate numeric,
    value_fx_rate numeric,
    current_value numeric not null,
    notes text,
    negative_amount_note text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, month)
  );
  create index us_trading_capital_entries_user_id_idx on us_trading_capital_entries (user_id);

  alter table us_trading_capital_entries enable row level security;

  create policy "user reads own us_trading_capital_entries" on us_trading_capital_entries for select using (user_id = auth.uid());
  create policy "user writes own us_trading_capital_entries" on us_trading_capital_entries for insert with check (user_id = auth.uid());
  create policy "user updates own us_trading_capital_entries" on us_trading_capital_entries for update using (user_id = auth.uid());
  create policy "user deletes own us_trading_capital_entries" on us_trading_capital_entries for delete using (user_id = auth.uid());
  ```
- Two independent annualized-return figures, both shown on the
  Overview (`lib/us-trading-capital-stats.ts`):
  - **Annualized Return (USD)** - identical XIRR mechanics to Mutual
    Funds/NPS, entirely in USD. An explicit user choice: rupee
    movement after each deposit's conversion is out of scope for this
    figure.
  - **Real Return (₹, FX-adjusted)** - a second, independently-tracked
    XIRR over an INR-denominated flow list: each month's deposit
    converted to INR at THAT MONTH's own rate (`inr_amount` directly
    when given, else `amount_added * fx_rate`), with the terminal flow
    being the latest entry's `current_value * value_fx_rate` (today's
    rate). Deliberately NOT the USD return rescaled by one rate at the
    end - that would silently ignore that every deposit converted at a
    different historical rate, defeating the point of a "real" return.
    `withdrawal` reuses that same month's `fx_rate` (no separate
    withdrawal-rate field exists - withdrawals are rare/optional for
    this account type, so this was my own judgment call, not something
    the request specified).
  - A month with a nonzero deposit/withdrawal but neither `inr_amount`
    nor `fx_rate` makes Real Return null from that month onward for
    every later month too (`realReturnBlockedReason:
    "missing_deposit_data"`) - the same "coverage broken, stays broken"
    idiom as `computeBenchmarkSeries`. A row whose own `value_fx_rate`
    is missing (but every deposit up to it IS known) gets
    `"missing_current_rate"` instead - two distinct Overview prompts
    ("Add the INR amount or FX rate for every deposit..." vs "Add
    today's USD/INR rate...") rather than one generic dash.
- This was an explicit direct follow-up ask mid-build (the Real Return
  metric wasn't in the original brief) - it ADDS a second FX-adjusted
  figure alongside the USD-only one, it doesn't replace it; both are
  shown side by side on the Overview card.
- Add-entry form: `inr_amount`/`fx_rate` live auto-fill the USD
  `amount_added` field (`convertInrToUsd`), always overridable by
  typing into it directly (deposits don't always convert at a clean
  rate) - the auto-fill stops recomputing the instant the user edits
  that field by hand.
- Sidebar: placed in `NAV_ITEMS_BEFORE_MUTUAL_FUNDS`, right after
  Journal - this is swing-trading capital, not long-term investing, so
  it belongs with the trading-side pages, not nested under the
  "Investment" section with Mutual Funds/NPS.
- Hand-verified both figures live (not just in unit tests): seeded a
  $1,000 deposit at ₹83/\$ (Jan 2024), a value-only check-in (Jul
  2024), and a $1,100 valuation at ₹90/\$ one year later (Jan 2025,
  2024 being a leap year - 366 days). Independently computed by hand:
  USD XIRR solves to ≈9.97% (rounds to the displayed "+10.0%" at 1
  decimal); Real Return solves to ≈19.22% (displayed "+19.2%") - a
  meaningfully different number from the USD figure, proving the
  rupee-side math is genuinely using the two different historical
  rates (not just rescaling the USD return by one multiplier). The
  live numbers matched both hand calculations exactly.
- 13 new tests in `lib/us-trading-capital-stats.test.ts`, including
  the hand-verified 10%-vs-23.75% scenario (a cleaner, round-number
  version of the same proof above), the `inr_amount`-overrides-`fx_rate`
  case, both blocked-reason cases, and the zero-flow-month-needs-no-FX-
  data case. Full suite 393/393, `tsc`/`eslint`/`npm run build` all
  clean. Live-verified in a real running dev server (sidebar link,
  Overview, year-grouped table, both returns), seeded/cleaned-up data
  and scratch files, no stray dev-server processes left running.

## 2026-11-27 - Code-review pass: 13 bugs fixed across the whole codebase

A requested "in-depth review of each line of code, fix the errors"
(plus a separate speed-up pass, queued next). Ran 4 independent
reviews in parallel (financial math, trading/sector analytics,
DB/API/auth, UI/performance) and fixed every confirmed bug below.

**Stale component state (same-route navigation doesn't remount):**
- `components/weekly-review/ReflectionBox.tsx` - the textarea's local
  `text`/`saved` state was seeded once via `useState(initialText)` and
  never resynced when Prev/Next Week changed `weekEnding` (a
  search-param-only nav, no remount) - a further edit would silently
  save a blend of the old week's text onto the new week's record.
  Fixed by adjusting state during render when `weekEnding` changes
  (React's documented pattern for this - **not** a `useEffect`, which
  this repo's stricter `react-hooks/set-state-in-effect` lint rule
  flags as an error for exactly this "derive state from a changed
  prop" case; the effect-based first draft of this fix had to be
  rewritten for that reason).
- `components/Sidebar.tsx` (`MutualFundsTreeNav`) - the profile list
  was seeded once from `initialProfiles` and never resynced when the
  layout re-fetched a fresh array after some *other* action's
  `router.refresh()` (adding a trade, saving a goal, ...). Same
  render-time-adjustment fix, keyed on prop reference identity.
  Live-verified: created a profile via a raw API call (bypassing the
  sidebar's own optimistic add), then saved a goal elsewhere (which
  calls `router.refresh()`) - the sidebar picked up the new profile
  without a full reload.
- `components/mutual-funds/MutualFundDashboard.tsx` (`GoalTracker`) -
  same class of bug: switching `?profile=` kept the previous profile's
  `editing`/`text` state, so a profile with no goal could render
  through the "goal exists" branch against a `null` `goalAmount`. Same
  render-time fix, keyed on `profileId`. Live-verified by switching
  between two seeded profiles with different goal states.
- `components/breakouts/SidePanel.tsx` - the `sectorContexts` and
  `note` fetch effects were missing the `cancelled`-flag guard the
  adjacent `bars` effect (and `ConstituentsPanel.tsx`) already use, so
  a fast row-switch could let an earlier, slower response overwrite
  the currently-selected row's panel. Added the same guard, matching
  the file's own established style exactly.

**Financial math:**
- `lib/mutual-fund-stats.ts` (`computeGoalProjection`) - a full
  withdrawal (`currentValue` at or below 0) with a still-positive XIRR
  fell through to `Math.log(goalAmount / 0)` = `Infinity`, rendered
  verbatim as "~Infinity months". Added an explicit `"no_capital"`
  status, checked before the log/division math ever runs - consistent
  with this file's own "never guess, always an explicit status"
  convention for `"reached"`/`"no_xirr"`/`"no_growth"`.
- Sign-inverted `gainPct` when net invested capital goes non-positive
  (4 near-identical sibling files: `lib/mutual-fund-stats.ts`,
  `lib/nps-stats.ts`, `lib/us-trading-capital-stats.ts`,
  `lib/net-worth-stats.ts`, plus the pooled total in the last one) -
  `gainPct = gainAbs / cumulativeInvested * 100` only guarded against
  `cumulativeInvested === 0`, so a withdrawal larger than net invested
  so far (`cumulativeInvested < 0`) inverted a real profit into a
  large negative percentage shown right next to the correctly-green
  gain amount. Changed the guard to `> 0` in all 4 (and the pooled
  Net Worth figure) - "% return on capital" isn't a meaningful number
  against a zero-or-negative base, so it's `null` (renders as the
  existing "—") rather than a computed-but-wrong one. A blind `abs()`
  was considered and rejected - that would hide a genuine loss on a
  negative base in the other direction, just as wrong.
- `lib/mutual-fund-csv.ts` (CSV import) - a row with no SIP/lumpsum/
  STP/other breakdown AND a blank `amount_added` cell was silently
  imported as a $0 contribution instead of being rejected, unlike the
  sibling checks already in place for `withdrawal`/`planned_amount`/
  `current_value` on the same row. Now rejected with a matching
  message. (One pre-existing test's fixture CSV had a blank
  `amount_added` cell where a real value was clearly intended for a
  different assertion - updated it to a real number rather than
  encode the old silently-wrong behavior as "expected".)

**Data assembly:**
- `lib/performance-data.ts` (Hold-vs-Sold) - "Actual P&L" summed every
  closed trade in range, while "Hypothetical hold P&L" summed only
  trades with a resolved live price - two different populations shown
  side by side as if comparable. Now both sums run over the same
  (`knownHeld`) population, and the Overview surfaces a
  `coveredTradeCount`/`totalClosedTradeCount` note when they're
  partial, rather than silently comparing mismatched sets.
- `lib/alert-health.ts` - `lastAlertAt` was derived from a fetch
  bounded to the last 2 weeks, so a webhook outage longer than that
  reported "no alerts ever" instead of the real, stale timestamp.
  Switched just that one field to the existing unbounded
  `getLatestAcceptedRawReceivedAt()` (already used by
  `lib/freshness-data.ts` for the same purpose) - the 2-week-bounded
  fetch stays for the this-week/last-week counts, which do need that
  window.
- `lib/weekly-review-data.ts` (focus-sector new/continuing/dropped) -
  compared against the prior week via an exact-date match, instead of
  the tolerant "at or before" lookup this codebase already uses
  elsewhere for the identical kind of week-over-week comparison
  (`lib/sector-metrics.ts`'s `snapshotAtOrBefore`). A single missed
  week's computation mislabeled every continuing focus sector as
  "new." Added `getLatestSectorMetricsWeekAtOrBefore` (new, in
  `lib/db/sectors.ts`) and used it to resolve the actual prior week
  to query.

**Auth/security:**
- `app/api/zerodha/callback/route.ts` - every sibling owner-only route
  (sector backfill, sector-map-resolve, kite-instrument-search) checks
  `isOwnerEmail(session.email)`; this one only checked that a session
  existed. Since `provider_session` is a single global row (no user
  scoping), a second allow-listed account completing their own Kite
  login could silently overwrite the owner's working connection. Added
  the same owner check (defense in depth - the Settings button is
  already hidden from non-owners, but the Kite login URL itself isn't
  gated).
- `lib/db/alerts.ts` (`searchTickerSuggestions`) - the live-search
  query was interpolated raw into a Supabase `.or()` filter string,
  so a search term containing `,`/`(`/`)` (PostgREST's filter-syntax
  reserved characters) could be parsed as extra filter clauses rather
  than a literal substring. Low real-world impact (`alerts` is global,
  non-sensitive data, already fully readable without this endpoint),
  but closed it off by stripping those characters
  (`sanitizeForOrFilter`, now its own tested function) before
  interpolating - real ticker/sector/industry text never contains them.
- `lib/market-hours.ts` - the market-close boundary was inclusive
  (`<=`), reporting the market open for one extra minute exactly at
  closing. Changed to `<` for the close comparison only (open stays
  inclusive - a market opens AT its opening minute).

**Verification:** full suite 409/409 (new/updated tests per item
above), `tsc`/`eslint` clean (eslint's remaining 6 errors + 3 warnings
are pre-existing, in files this pass didn't touch - confirmed by
re-running eslint before and after: same count, same locations),
`npm run build` clean. Live-verified in a real running dev server:
ReflectionBox week-switching, Sidebar profile-list refresh after an
external change, GoalTracker profile-switching, and a Breakouts
row-click sanity check (no console errors) - seeded/cleaned-up data
and scratch files, no stray dev-server processes left running.

## 2026-11-27 - Performance pass: "boost the website speed"

Follow-up to the same code-review ask, done sequentially after the 13 bug
fixes (same files were in play, avoided running both in parallel).

**1. Unnecessary client-side rendering boundary.** `MutualFundDashboard.tsx`
was `"use client"` top-to-bottom, even though only its inline goal-editing
form actually needed interactivity - the stat tiles, change lines, and chart
wrapper are static. Checked `NpsDashboard.tsx` and `USTradingCapitalDashboard.tsx`
first and found they were *already* Server Components (no client directive at
all) - only Mutual Funds had this problem, since it's the only one of the
three with an inline editable widget (the goal tracker). Fixed by extracting
`GoalTracker` into its own `"use client"` file
(`components/mutual-funds/GoalTracker.tsx`), leaving `MutualFundDashboard.tsx`
as a plain Server Component that renders it as a child.

Measured via each page's client-reference-manifest chunk list (summed file
sizes of every chunk the page actually references - `next build`'s Turbopack
output doesn't print a First Load JS table for this all-dynamic app, so this
is the direct substitute):
- `/mutual-funds`: 84,176 → 76,078 bytes referenced (-8,098 bytes, ~9.6%)
- `/nps`, `/us-trading-capital`: unchanged (already correct, not touched)

**2. Missing `loading.tsx`.** Added to the 6 routes that didn't have one:
`performance`, `sectors`, `net-worth`, `nps`, `us-trading-capital`, `review`.
Each matches its page's actual shape using the existing shared
`components/Skeleton.tsx` building blocks (no new visual language) - e.g.
`nps`/`us-trading-capital` copy the `mutual-funds` skeleton exactly (same
page shape), `sectors` adds a toggle-row + heatmap block, `review` uses a
two-column block pair instead of stat cards since that page has no Overview
card.

**3. Broader audit, nothing further changed:**
- Checked every sizeable `"use client"` component (`Sidebar.tsx`,
  `YearSection.tsx` ×3, `SectorsTable.tsx`, `BreakoutsTable.tsx`, the
  `AddEntryModal`s). All are legitimately interactive throughout (inline
  per-row editing, sort/filter state, forms) - splitting further would be a
  large, risky refactor for no clear win, so left as-is.
- NPS/US Trading Capital/Net Worth's wealth-growth charts already go through
  the established `next/dynamic(..., { ssr: false })` lazy-load pattern -
  confirmed, not just assumed.
- Checked every `page.tsx`'s data-loading section for sequential `await`s
  that should be `Promise.all`'d. The only two standalone-await pages (NPS,
  US Trading Capital) have a genuine dependency (`listXEntries` needs
  `session.userId`) - not parallelizable, nothing to fix. Every other page
  already uses `Promise.all` correctly.
- `SectorsTable.tsx` was already the one place doing sort/filter with
  `useMemo` correctly; checked `TradesTable.tsx`/`BreakoutsTable.tsx`/the
  `YearSection`s for the same gap - none do unmemoized sorting themselves
  (data arrives pre-sorted, or there's no sort toggle), so nothing to add.
- `next.config.ts` reviewed - already minimal and intentional (Cache
  Components off on purpose, Tailwind Turbopack loader only). Nothing
  speculative added.

Full suite 409/409, `tsc`/`eslint` clean (same 9 pre-existing problems as
before this pass, none in touched files), `npm run build` clean. Live-verified:
seeded a real entry + set a goal through the split `GoalTracker` end-to-end
(save → progress bar → timeline text all correct), confirmed all 6 new
`loading.tsx` routes render with no errors. Seeded data and scratch files
cleaned up, no stray dev-server processes.

## 2026-11-27 - Cleared the last 9 pre-existing lint problems

Both passes above kept reporting "9 pre-existing problems, unrelated" and
moved on, correctly, since neither was in scope to fix them. Closing them out
now since the user asked for an in-depth review across the whole codebase,
not just the two confirmed findings.

- **`lib/use-quotes.ts`**: `itemsRef.current = items` was assigned directly
  in the render body (`react-hooks/refs`) - mutating a ref during render
  breaks React's render-purity contract (can go stale across an abandoned/
  retried concurrent render). Moved the assignment into a dependency-less
  `useEffect` (runs after every render, same effective timing, now safe).
  This also made the `eslint-disable-next-line react-hooks/exhaustive-deps`
  on the polling effect provably unnecessary - removed it.
- **`app/login/page.tsx`**: `Math.random()` called directly in a Server
  Component's render body (`react-hooks/purity`). First tried moving the
  random pick into `LoginQuoteRotator` (the client component) via a
  `useState` lazy initializer - this was wrong and caught by my own live
  verification: Next.js server-renders client components for the initial
  HTML too, so the initializer ran once during SSR and again during
  hydration, picking two different quotes and producing a real hydration
  mismatch (confirmed via a headless Playwright check before reverting).
  Reverted to computing `initialIndex` once on the server and passing it
  down as a prop (the original, correct approach), with a targeted
  `eslint-disable-next-line react-hooks/purity` and a comment explaining
  why: this route is always dynamically server-rendered per-request (never
  statically generated/cached/reused), so a fresh random index per request
  is the intended behavior, not the render-reuse hazard the rule guards
  against.
- **`components/breakouts/SidePanel.tsx`** (3× `react-hooks/set-state-in-effect`):
  all three data-fetching effects (weekly bars, sector context, note) reset
  their own state synchronously at the top of the effect before fetching,
  purely so switching the selected row shows a clean loading state instead
  of the previous row's stale data. Root-caused instead of patched: gave
  `<SidePanel>` a `key={selectedRow.id}` at its one call site
  (`BreakoutsTable.tsx`), so switching rows now cleanly remounts the whole
  panel - each `useState`'s own initial value (`true`/`[]`/`null`/`false`)
  is already the correct "fresh" state, so the three manual resets could be
  deleted outright rather than restructured. Also deleted one now-genuinely-
  dead reset (`setChartLoading(false)` in the no-provider-symbol branch) -
  the render already short-circuits on `row.providerSymbol === null` before
  ever checking `chartLoading`, so that line did nothing observable.
- **`react/no-unescaped-entities`**: a raw apostrophe in "this ticker's
  provider symbol" in the same file - escaped to `&apos;s`.
- **Two `@typescript-eslint/no-unused-vars` warnings** (`lib/webhook/process.ts`,
  `scripts/seed-sample-alerts.mjs`): both are `const { secret: _secret, ...rest } = x`-
  style destructuring used only to exclude a key from a `...rest` spread
  (stripping a webhook secret before logging/storing) - intentionally
  unused, not a mistake. Rather than two scattered inline disables, added
  `varsIgnorePattern: "^_"` to `eslint.config.mjs`'s existing
  `@typescript-eslint/no-unused-vars` rule (alongside the already-standard
  `argsIgnorePattern: "^_"` for unused function args), so the `_`-prefix
  convention is honored consistently everywhere, including future code.

`tsc`/`eslint` now fully clean, 0 problems. Full suite 409/409, `npm run build`
clean. Live-verified: reloaded `/login` 3 times headless, confirmed a
different quote each time with zero console/hydration errors (the exact
regression the first, reverted attempt introduced). Scratch scripts removed,
no stray dev-server processes.

## 2026-11-27 - Net Worth breakdown table: entity names link to their source page

User ask: clicking a name in the Net Worth breakdown table should jump to
that entity's own page. Added an `href` to `NetWorthEntity`/
`NetWorthBreakdownRow` (`lib/net-worth-stats.ts`) rather than deriving it in
the component - a Mutual Fund profile's link needs its `profile_id`
(`/mutual-funds?profile=<id>`), which only `app/(app)/net-worth/page.tsx`
has; NPS always links to the flat `/nps`. The breakdown-computation function
itself stays decoupled from routing concerns (it already deliberately avoids
importing either tracker's real types) - it just passes the `href` string
through unchanged.

Live-verified by logging in, seeding a real Mutual Fund entry (Self profile)
and an NPS entry, then clicking both names in the breakdown table: Self →
`/mutual-funds?profile=<its real id>`, NPS → `/nps`, both landing correctly.
Full suite 409/409 (one unrelated, pre-existing flaky timeout in
`sector-backfill-orchestrator.test.ts` under parallel load - passes cleanly
in isolation, not touched by this change), `tsc`/`eslint` clean, `npm run
build` clean.

## 2026-11-27 - Net Worth Overview: "Safe SWP sustains for N years"

User ask: show how long the Safe SWP figure would sustain the combined net
worth. The 4% rule itself is recalculated fresh off whatever the corpus is
each month (by design, DECISIONS.md's earlier SWP-model decision), so under
that rule the corpus never technically hits zero - there's no "years until
depleted" to read off it directly. Clarified with the user which assumption
to project under (asked via AskUserQuestion): freeze TODAY's Safe SWP amount
as a fixed annual withdrawal, and grow the remaining corpus at the current
Combined XIRR (not a 0%-growth conservative assumption, which would always
show exactly 25 years for everyone and tell nobody anything personal).

- `computeSafeSwpSustainYears(currentValue, xirrPct)` (new, `lib/mutual-fund-stats.ts`,
  alongside the existing `computeSafeSwpMonthly`/`SWP_ANNUAL_RATE_PCT`, both
  now exported): closed-form solution to the standard fixed-withdrawal
  depletion formula, `t = ln(W / (W - currentValue*r)) / ln(1+r)` where
  `W = 4% * currentValue`. Explicit states instead of a guessed number, same
  philosophy as the existing `computeGoalProjection`: `"no_capital"`
  (currentValue ≤ 0), `"no_xirr"` (no since-inception XIRR yet), `"invalid_rate"`
  (XIRR ≤ -100%, where `ln(1+r)` is undefined), `"indefinite"` (current XIRR
  already ≥ 4%, so under a fixed withdrawal the corpus never depletes - a
  real "forever," not a huge-but-finite number), `"projected"` (the only
  case with an actual year count; `r === 0` is its own branch since the
  general formula is 0/0 there - correctly always exactly 25 years,
  independent of the amount, matching the declined conservative option by
  construction).
- Wired into `NetWorthDashboard`/`computeNetWorthDashboard` (`lib/net-worth-stats.ts`):
  new `safeSwpMonthly`/`safeSwpSustain` fields, reusing the two Mutual-Fund
  functions directly on the pooled `currentValue`/`xirrPct` rather than
  duplicating the formula - this is the combined net worth's own number, not
  a sum/average of each entity's individual Safe SWP.
- UI: a 5th stat tile on the Net Worth Overview (`components/net-worth/NetWorthDashboard.tsx`),
  same "Safe SWP*" label/footnote pattern Mutual Funds already uses, with the
  sustain text shown inline next to the monthly amount.

Hand-verified the closed form itself: a dedicated test plugs the computed
`years` back into the depletion formula and asserts the resulting corpus is
≈0 (rather than trusting hand arithmetic), plus the `r=0` branch is checked
to always equal exactly 25 regardless of amount. Live-verified: seeded two
months of real Mutual Fund data (3% realized return), confirmed the
displayed "sustains ~46.7 yrs" matches an independent recomputation of the
same formula from the actual numbers shown. Full suite 417/417, `tsc`/
`eslint`/`npm run build` all clean, no stray dev-server processes, scratch
files removed.

## 2026-11-27 - Two more sidebar segments: "Scanner" and "Trading"

User asked how many segments the sidebar logically needs "as of now," then
to build the suggested answer. Recommended and built: 3 segments total, plus
2 standalone anchor items that don't need one each (a segment exists to
group ≥2 related siblings; a one-of-a-kind page doesn't need a label):

- **Dashboard** - standalone, stays at the top.
- **Scanner** (new) - Breakouts, Pullbacks, Sectors - finding new signals,
  pure market screening, no personal data.
- **Trading** (new) - Journal, US Trading Capital, Weekly Review,
  Performance - everything about the user's own trades: logging, capital,
  and reviewing results. US Trading Capital moves here from its previous
  standalone spot right after Journal - it was already grouped with the
  trading-side pages conceptually, this just gives that grouping a label.
- **Investment** (existing, unchanged) - Net Worth, Mutual Funds, NPS.
- **Settings** - standalone, stays at the bottom.

Implementation:
- `InvestmentSectionLabel` generalized to `SidebarSectionLabel` (takes an
  `apiPath` prop) so all three segments share one component instead of
  three near-identical copies - same flat, non-collapsible, renameable
  label-between-two-dividers design as "Investment" (DECISIONS.md's earlier
  hand-sketched correction), never a tree/hierarchy.
- Two new `user_settings` columns (`nav_scanner_label`, `nav_trading_label`,
  migration `0014`, defaults "Scanner"/"Trading"), two new setters
  (`setUserNavScannerLabel`/`setUserNavTradingLabel`, same trim/reject-empty
  pattern as the existing `setUserNavLongTermLabel` - three small one-liners
  rather than one generalized setter, since that's genuinely simpler at
  three call sites), two new API routes mirroring `nav-long-term-label`'s
  route exactly.
- The repeated `<Link>` markup across the old `NAV_ITEMS_BEFORE/AFTER`
  arrays was extracted into a shared `NavLink` component (active-highlight,
  prefetch-off, collapsed-mode logic lives in exactly one place now),
  reused for every standalone item and every item inside a segment.

Live-verified: renamed all three segments independently (Scanner → Screener,
Trading → Active Trading), confirmed each persists after a full page
reload and doesn't affect the other two labels or the Investment label.
Visited every page in the new structure with zero console errors (one
unrelated, pre-existing hydration warning in `RegimeCard` on `/dashboard` -
a live market-regime widget racing between server and client fetch, not
touched by and unrelated to this change). Full suite 420/420, `tsc`/
`eslint`/`npm run build` all clean.

**Paste into Supabase's SQL editor:**
```sql
alter table public.user_settings
  add column if not exists nav_scanner_label text not null default 'Scanner';

alter table public.user_settings
  add column if not exists nav_trading_label text not null default 'Trading';
```

## 2026-11-27 - Net Worth Overview: pooled "vs last month"/"vs same month last year"

User ask: on the Net Worth Overview, show how much the WHOLE combined
portfolio (every segment, every person's profile, Mutual Funds + NPS) has
changed vs the previous month's entry.

Each entity's own `vsLastMonth`/`vsLastYear` (in `lib/mutual-fund-stats.ts`/
`lib/nps-stats.ts`) requires an EXACT entry for that entity at exactly one
month (or year) before - null otherwise, by design, so a single tracker
never shows an approximated change. That rule doesn't transfer cleanly to a
POOLED comparison across several entities with different entry cadences: if
Self enters every month but Wife only entered last month and NPS skipped
this one, requiring an exact match from every entity at the exact same
calendar month would make the combined figure show "—" far more often than
it should. Instead, reused the SAME forward-fill convention
`computeNetWorthWealthSeries`/the terminal-value calc in
`computeNetWorthDashboard` already use: each entity's value *as of* the
comparison month (its latest entry at or before that date, which may be
earlier than the date itself) is summed into that month's combined total.

- New `combinedValueAtOrBefore(entities, month)` (`lib/net-worth-stats.ts`):
  sums every entity's forward-filled value as of `month`; an entity with NO
  entry at or before `month` contributes 0 (it genuinely didn't hold
  anything yet - e.g. US Trading Capital opened mid-year - not an
  exclusion), UNLESS literally no entity has any entry that early, in which
  case the whole comparison is null (nothing to compare against at all,
  same "no_capital"-style explicit-state discipline used elsewhere).
- `periodChange` (the existing abs/pct-change formula) exported from
  `lib/mutual-fund-stats.ts` and reused directly rather than reimplemented.
- **Reuse cleanup while here**: the `ChangeLine` tile component was
  byte-for-byte copy-pasted into `MutualFundDashboard.tsx`, `NpsDashboard.tsx`,
  and `USTradingCapitalDashboard.tsx` (only the `market` argument to
  `formatMoney` differed). Extracted to `components/ChangeLine.tsx` with an
  explicit `market` prop, all three call sites updated, and Net Worth
  becomes its fourth user instead of a fourth copy.

Hand-verified live: seeded Self (3 months, growing) + NPS (opened one month
after Self, forward-filled correctly into the comparison), confirmed the
displayed "+₹10,000" matched an independent hand-calculation from the raw
seeded numbers exactly, and "vs same month last year" correctly showed "—"
since no entity existed 12 months back yet. New unit tests cover: pooling
across staggered entry cadences, an entity contributing 0 (not an
exclusion) before it opened, the true "nothing existed yet" null case, and
the 12-months-back comparison. Full suite 423/424 (one unrelated,
pre-existing flaky timeout in `sector-backfill-orchestrator.test.ts` under
parallel load, independently reproduced in isolation too and already
documented as pre-existing test-infra flakiness earlier in this file - not
touched by this change), `tsc`/`eslint`/`npm run build` all clean.

## 2026-11-27 - "If you retired today" pension estimate on the NPS Overview

User ask: on the NPS Overview specifically (not Mutual Funds, not Net
Worth), show the exact monthly pension possible if they retired right now,
applying the real NPS exit-withdrawal rules (lump sum + mandatory annuity
purchase).

Researched the actual rules first (WebSearch) rather than assume: PFRDA's
December 2025 Exits and Withdrawals (Amendment) Regulations lowered the
mandatory annuity share for non-government subscribers from 40% to 20% (up
to 80% lump sum now allowed); government-sector subscribers were NOT
changed and remain at a 40% minimum annuity / 60% maximum lump sum. Asked
the user which they are (AskUserQuestion) rather than guess - answer:
government sector, so the calculator defaults to 60% lump sum.

The other unknown - what annuity rate the eventual pension actually comes
out to - genuinely cannot be computed by this app: it depends on the
specific insurer, plan type (life-only vs with-return-of-purchase-price),
and the subscriber's age at purchase, and there is no live rate feed
anywhere in this app. A second WebSearch found current market rates
cluster roughly 5.5%-7.5% p.a. - used 6% as a reasonable starting default,
never presented as fact.

Given both the split % and the rate are genuinely user-supplied assumptions
(not facts this app can look up), built this as a transparent, fully
editable what-if calculator rather than a fixed black-box number:
- `computeRetirementPensionEstimate(currentValue, lumpSumPct, annuityRatePct)`
  (new, `lib/nps-stats.ts`): `lumpSumAmount = currentValue * lumpSumPct/100`,
  `annuityAmount = currentValue - lumpSumAmount`,
  `monthlyPension = annuityAmount * annuityRatePct/100 / 12`. Both inputs
  clamped defensively (0-100 for the %, >=0 for the rate) so a stray
  out-of-range input produces a sane zero/boundary result instead of a
  negative number, never silently guessed. Null only when there's no
  corpus yet (nothing to estimate from).
- `components/nps/RetirementPensionEstimator.tsx` (new, client component -
  `NpsDashboard.tsx` itself stays a Server Component, same split-out
  pattern as `GoalTracker.tsx`): two live-editable inputs (lump sum %,
  annuity rate %), defaulting to 60%/6%, recomputing instantly with no
  server round-trip (purely derived from props + local input state - this
  is a what-if calculator, not a setting to persist, so no migration/API
  route needed). Shows lump sum amount, annuity purchase amount, and the
  resulting monthly pension, plus an explicit disclaimer covering both the
  recent rule change and the rate assumption. Scoped to the NPS Overview
  only, per the ask - not added to Mutual Funds or Net Worth.

Live-verified: seeded a real ₹10,00,000 NPS corpus, confirmed the default
60%/6% inputs produce exactly ₹6,00,000 lump sum / ₹4,00,000 annuity /
₹2,000 monthly pension, then changed the inputs to 40%/7% and confirmed
₹4,00,000 / ₹6,00,000 / ₹3,500 - both match the formula by hand. Confirmed
the estimator does NOT appear on `/mutual-funds` or `/net-worth`. Full
suite 429/429, `tsc`/`eslint`/`npm run build` all clean.

Sources checked for the regulatory and rate claims above:
- [PFRDA eases NPS exit rules for non-government subscribers, lowers mandatory annuity to 20%](https://www.businesstoday.in/personal-finance/retirement-planning/story/pfrda-eases-nps-exit-rules-for-non-government-subscribers-lowers-mandatory-annuity-to-20-507010-2025-12-17)
- [NPS changes 2025: 80% withdrawal, more lump sum, less annuity - exit relief](https://www.business-standard.com/finance/personal-finance/nps-changes-2025-80-withdrawal-more-lump-sum-less-annuity-exit-relief-125122200156_1.html)
- [Annuity rate in NPS 2025: how much pension your corpus can buy](https://www.pnbmetlife.com/articles/retirement/annunity-rate-in-nps-2025-how-much-pension-your-corpus-can-buy.html)

## 2026-11-27 - Net Worth Overview: combined Profit/Loss change vs last month/year

User ask: on Net Worth, show how the combined Profit/Loss (all Mutual Fund
profiles + NPS) has increased vs last month, and vs last year - distinct
from the "Value vs last month"/"vs same month last year" tiles already
there (added earlier this session), which track raw portfolio VALUE.

The distinction matters: a value increase can come from a fresh
contribution, not from actual investment performance. Example (used as the
hand-verified test case): investing ₹1,00,000 in January (gain ₹0), then
adding another ₹50,000 in February while the value rises to ₹1,60,000
(gain ₹10,000) - the raw value change is +₹60,000, but only ₹10,000 of that
is real profit growth; the other ₹50,000 is just the new principal. The
existing "Value vs last month" tile correctly shows +60,000; this new
metric needed to show +10,000.

- Generalized `combinedValueAtOrBefore` (value-only) into
  `combinedInvestedAndValueAtOrBefore` (`lib/net-worth-stats.ts`) - same
  forward-fill-per-entity convention, now also summing each entity's
  `cumulativeInvested` so the gain (value - invested) at each comparison
  date can be derived without a second pass over the data.
- New `gainVsLastMonth`/`gainVsLastYear` fields on `NetWorthDashboard`:
  `periodChange(currentGain, pastValue - pastInvested)` at the same two
  comparison dates `vsLastMonth`/`vsLastYear` already use. Null under the
  identical "nothing to compare against yet" condition.
- Renamed the existing tiles to "Value vs last month"/"Value vs same month
  last year" (from the bare "vs last month"/...) so the new "P&L vs last
  month"/"P&L vs same month last year" tiles sit next to them without being
  confused for the same thing - each tile's tooltip spells out the
  distinction explicitly.

Hand-verified with the exact scenario above (live-seeded): displayed "Value
vs last month: +₹60,000" and "P&L vs last month: +₹10,000" simultaneously,
matching the hand calculation exactly. New unit tests also cover: pooling
gain across staggered entity cadences (one entity's gain forward-filled
while another updates), and the shared null condition. Full suite 432/432,
`tsc`/`eslint`/`npm run build` all clean.

## 2026-11-27 - Net Worth Overview visual redesign

User ask: the Overview card had grown to 9 equal-weight tiles (current
value, invested, gain, XIRR, 4 change figures, Safe SWP) with no visual
hierarchy - "too much data lying there," arrange it beautifully.

Restructured `components/net-worth/NetWorthDashboard.tsx` into tiers
instead of a flat grid, no data removed or changed, pure presentation:
- **Hero**: Current value alone, much larger (34px vs the old uniform
  22px), with Combined XIRR next to it as a colored `Chip` badge instead
  of its own separate same-sized tile - XIRR is a rate *about* the hero
  number, not a peer of it.
- **Secondary row**: Total invested / Overall gain, smaller than the hero,
  directly under it (what built that number), separated by a thin
  border-top rule.
- **Change sub-panel**: the 4 "vs last month/year × Value/P&L" figures
  were 4 separate equal-weight tiles - collapsed into one small 2-column
  × 2-row grid inside a bordered `bg-panel-alt` box, since they're
  naturally one matrix (two time periods crossed with two metrics), not
  four independent facts. A new local `ChangeCell` (just the colored
  amount+pct, no repeated label) renders each cell; column headers
  ("Value"/"P&L") and row headers ("vs last month"/"vs last year") carry
  the labeling instead of repeating it 4 times.
- **Safe SWP**: moved into the same bordered `bg-panel-alt` sub-panel
  treatment as Change, so the two "extra" groups read as a consistent
  visual tier below the hero/secondary numbers, not scattered tiles.
- Wealth-growth chart column unchanged.

Live-verified with realistic multi-month data (2 Mutual Fund profiles +
NPS) via full-page screenshots at desktop (1440px) and mobile (390px) -
confirmed the hierarchy reads cleanly and nothing clips/overflows at
either size, zero console errors. Breakdown table below (separate card)
left untouched - out of scope for this pass. Full suite 431/432 (the
same pre-existing, unrelated flaky `sector-backfill-orchestrator.test.ts`
timeout documented earlier in this file), `tsc`/`eslint`/`npm run build`
all clean.

## 2026-11-27 - Same visual hierarchy applied to Mutual Funds, NPS, US Trading Capital

User asked for the Net Worth Overview redesign to be applied to the other
three Overview cards too, which had the identical flat-tile problem.

Same tiering as Net Worth: hero Current Value (34px) with its own return
figure as a `Chip` badge beside it, a smaller secondary Invested/Gain row,
a bordered `bg-panel-alt` "Change" sub-panel (vs last month/vs last year -
these three trackers only have the one metric each, not Net Worth's
Value-vs-P&L pair, so it's a simple 2-column row of `ChangeLine`s rather
than a matrix), then each tracker's own extra panel:
- **Mutual Funds**: Safe SWP sub-panel, then `GoalTracker` (already its
  own bordered box - removed its now-meaningless `sm:col-span-3`, a
  leftover from the old 3-column grid it's no longer inside).
- **NPS**: Safe SWP sub-panel, then `RetirementPensionEstimator` (same
  stale `sm:col-span-3` removed).
- **US Trading Capital**: no Safe SWP (doesn't apply to a trading-capital
  account) - instead "Real Return (₹, FX-adjusted)" got its own sub-panel
  (it already had the most explanatory text of anything on these cards,
  via its blocked-reason states, so it earns the same dedicated-box
  treatment Safe SWP gets elsewhere). Hero chip reads "USD return" instead
  of "XIRR" to match its own existing terminology.

Live-verified via screenshots on all three pages with realistic seeded
data (Mutual Funds: goal set + 3 months; NPS: 3 months + the pension
estimator; US Trading Capital: 3 months with real INR/FX data) - hierarchy
reads cleanly on all three, no clipping, zero console errors. Full suite
432/432, `tsc`/`eslint`/`npm run build` all clean.

## 2026-11-27 - Deep audit: formulas, bugs, performance, uniformity

User asked for a full pass: re-verify every formula, find and fix bugs,
make the site faster, and fix inconsistencies. Ran 4 parallel review
agents (formula cross-verification, bug hunt in everything built since the
last big review, a performance re-audit, and a visual/code uniformity
pass), then fixed everything they found:

1. **Formula bug** - `gainVsLastMonth`/`gainVsLastYear` (`lib/net-worth-stats.ts`)
   fed a gain figure (which can be negative) into `periodChange`, built for
   dividing by a non-negative value - inverted the sign whenever the
   comparison period's P&L was itself a loss (e.g. a real +₹11,000
   turnaround from a -₹10,000 loss showed as "-110%"). Fixed with a
   dedicated `gainPeriodChange` that returns `null` for the percent
   whenever the comparison base isn't positive, matching the exact
   discipline this file's own `gainPct` already uses. New tests cover both
   the null case and a normal positive-base case.
2. **Bug** - `SidebarSectionLabel` (Investment/Scanner/Trading) never
   resynced its `label` from a changed `initialLabel` prop, going stale
   across tabs/devices after a rename - the exact bug class already fixed
   for `MutualFundsTreeNav`'s profile list in this same file, missed here
   and tripled across 3 segments. Fixed with the identical render-time
   resync pattern. Also added a `savingLabel` re-entry guard to
   `submitRename()` against a double-fire from `onSubmit` + `onBlur`.
3. **Bug** - `TopSectorsCard` (Dashboard widget) hardcoded `text-pos` for
   every Mansfield RS value regardless of sign, showing negative RS in
   green while the Sectors page correctly shows it in red for the same
   number. Fixed by promoting `SectorsTable.tsx`'s local `colorForSigned`
   into a shared export in `lib/format-money.ts` (alongside
   `formatMoney`/`formatPct`, the same "how do I render a number" concern)
   and using it in both places.
4. **Performance** - `app/(app)/net-worth/page.tsx` serialized
   `listNpsEntries` behind `listMutualFundProfiles` even though it only
   depends on `session.userId`. Now both run in one `Promise.all`, with
   the per-profile Mutual Fund entries fetch (which genuinely depends on
   the resolved profiles) in a second `Promise.all` after.
5. **Uniformity** - Breakouts/Pullbacks were the only freshness-sensitive
   pages missing `DataFreshnessStrip`; added it with the same
   `getFreshnessData()`/`Promise.all` pattern every other page uses.
6. **Uniformity** - Journal's stat-tile row duplicated Performance's
   `Card` component's markup inline at `text-[30px]` instead of the
   shared `text-2xl`. Exported `Card` from `components/performance/StatsCards.tsx`
   and had Journal import and use it directly - genuine reuse, not just a
   size match.
7. **Uniformity** - `GoalTracker`'s progress-bar panel used `border-border`
   instead of `border-border-strong`, the one-off among every other extra
   sub-panel across all 4 dashboards (including this component's own
   editing-state panel). One-class fix.
8. **Correctness nit** - US Trading Capital's `realReturnBlockedReason`
   collapsed a missing-withdrawal-conversion-rate case into
   `"missing_deposit_data"`, pointing the user at the wrong field. Added a
   distinct `"missing_withdrawal_data"` reason (remembered once coverage
   first breaks, not recomputed per row) with its own prompt text.
9. **Cleanup** - extracted the "no entries yet" empty-state box (copy-pasted
   across 10+ files) into a shared `components/EmptyState.tsx`, used by all
   4 dashboards and `StatsCards.tsx`.
10. **Uniformity** - Net Worth's Overview card had `mb-4` where its 3
    siblings use `mb-3.5` - fixed to match.

**Also discovered live, mid-fix, from the user's own report**: making
all 4 Overview cards `sticky` (items 1 and 10 above, plus the earlier
redesign commits) backfired once the cards grew tall with the new
hero/secondary/Change/extra-panel hierarchy - on a shorter viewport
(reported on a MacBook), the pinned card could cover the content below it
entirely while scrolling. Removed `sticky`/the `bg-bg` masking strip from
all 4 Overview cards (Mutual Funds, NPS, US Trading Capital, Net Worth) -
the cards are tall enough now that sticky positioning does more harm than
good; a normal, un-pinned card guarantees nothing below it is ever hidden.
Live-verified: scrolled 400px on Mutual Funds, confirmed the Overview card
scrolls away (not pinned) and the entry table below stays fully reachable.

The fix pass for items 1-10 was originally run as a background fork,
which hit a 5-hour API rate-limit mid-task right after its final
test/build step. Rather than trust its own unreviewed completion note, I
independently re-read every diff against the original findings before
accepting any of it (all correct, well-tested, nothing suspicious) and
finished verification myself.

Full suite 435/435, `tsc`/`eslint`/`npm run build` all clean. No DB
migration needed - every fix here is pure logic/presentation.

## 2026-11-27 - NPS "Invested = Valuation" investigated (not a bug); Retirement Pension Estimator made compact

User reported Invested and Valuation showing the same figure for 2021 on
NPS, and that the "If you retired today" panel was too large/not visually
appealing.

**Invested = Valuation investigation**: read `lib/nps-stats.ts` and
`components/nps/YearSection.tsx` end to end - "Invested" renders
`row.cumulativeAdded` (every month's `amount_added` summed to date, never
reduced by a withdrawal - matches its own header tooltip exactly) and
"Valuation" renders `row.entry.current_value` (that month's own typed
balance) - two genuinely different fields, cross-checked against
`lib/mutual-fund-stats.ts`'s identical logic with no divergence found. Not
a code bug: the two numbers coincide exactly when a month's typed
`current_value` equals the cumulative amount added up to that point - the
expected, common case for a first-ever entry (nothing has grown/shrunk
yet) or a backfilled historical month entered with the invested amount as
a placeholder valuation. Live-reproduced this exact pattern with a fresh
seeded first-month entry to confirm the mechanism, then asked the user to
confirm what they actually entered for 2021 rather than guess at their
real data.

**Retirement Pension Estimator redesign** (`components/nps/RetirementPensionEstimator.tsx`):
replaced the stacked layout (full label+input rows, a separate 3-column
results grid, a permanent 4-line disclaimer paragraph) with one compact
panel: the headline monthly pension now sits in the header row (same
hero-emphasis pattern as the other sub-panels), the two inputs sit inline
with a one-line "→ lump sum + annuity" summary, and the disclaimer is cut
to one short always-visible line with the fuller original explanation
still available via a `title` tooltip on it. Card height roughly halved.
Live-verified at desktop (1440px) and mobile (390px) - reads cleanly at
both sizes, no overflow, zero console errors. Full suite 435/435,
`tsc`/`eslint`/`npm run build` all clean.

## 2026-11-30 - Journal removed; US Trading Capital renamed to US Market Business

Direct ask: remove the Journal feature entirely, clean up the dead code it
leaves behind, scan US Trading Capital for its own dead code, and rename
"US Trading Capital" to "US Market Business" everywhere user-facing.

**Journal removal.** Deleted `app/(app)/journal/*` and the Journal-only
components (`AddTradeModal`, `TradesTable`, `YearlyTradesTable`,
`PnlCalendar`, `ResetAllButton`), `lib/journal-data.ts`,
`lib/journal-calendar.ts`, and `app/api/trades/[id]/route.ts` (PATCH/
DELETE, only ever called by Journal's own table). Two pieces of
`components/journal/*` were NOT Journal-exclusive and had to be relocated,
not deleted: `StrategyResultsTable.tsx` → `components/performance/` (the
Performance page imports it directly) and `AddToButton.tsx` →
`components/trades/` (Breakouts/Pullbacks/Sectors' per-row "quick-add a
trade" action, which POSTs to the same `trades` table Performance/Weekly
Review read from - its UI text said "Journal" throughout, relabelled to
"Trade Log" since there's no longer a page by that name to add to).
Confirmed via a full dependency trace first: Performance
(`lib/performance-data.ts`) and Weekly Review (`lib/weekly-review-data.ts`)
read the `trades` table directly via `lib/db/trades.ts`, with zero
dependency on Journal's page or data-assembly code - the Phase 2 "repoint
journal-data.ts at trade_executions" idea (noted as deferred when the
Capital Tracker was built) never happened, so the `trades` table stays
exactly as-is, still live, just with no dedicated page of its own anymore.
Trimmed `lib/trade-stats.ts` to what Performance/Weekly Review actually
use (`closedTradePnl`, `computeTradeStats`, `computeStrategyResults`,
`daysBetween`, `rMultiple`) and removed what only Journal's deleted UI
called (`computeYearlyBreakdown`, `openTradePnl` and their types).
Collateral dead code one level further out: `lib/time.ts`'s
`todayInMarketTimezone` had no caller left anywhere but its own test
(Journal's P&L calendar was the only real one) - removed.

**US Trading Capital dead code.** While renaming, found a second, older
layer of dead code predating even the already-cleaned-up old dashboard
components: `lib/us-trading-capital-stats.ts`'s `buildUsTradingCapitalView`
(plus its whole supporting type graph - `UsTradingCapitalEntryView`,
`UsTradingCapitalDashboard`, `UsTradingCapitalYearGroup`,
`resolveInrEquivalent`, `periodChange`) had zero real callers anywhere,
only its own test file - the old monthly tracker's dual-XIRR dashboard
math, orphaned when that UI was deleted. Only `convertInrToUsd` was still
alive (used by `AddCashFlowModal`'s INR auto-fill); kept just that,
renamed the file to `lib/capital-fx.ts` to match the `lib/capital-*.ts`
naming already used by the Capital Tracker's other lib files. Also trimmed
`lib/db/us-trading-capital.ts` to read-only (`listUsTradingCapitalEntries`
only) - its upsert/update/delete/get-by-id functions backed two API routes
(`app/api/us-trading-capital/route.ts`, `.../[id]/route.ts`) that were
themselves already dead (orphaned the same way, confirmed via repo-wide
fetch-call search, not just a grep for the function names).

**Rename.** "US Trading Capital" → "US Market Business": the route folder
(`app/(app)/us-trading-capital` → `.../us-market-business`), the page
title, the sidebar nav entry and its icon (`UsTradingCapitalIcon` →
`UsMarketBusinessIcon`), and the live API route for the legacy-import
button (`app/api/us-trading-capital/import-as-cash-flows` → `app/api/
us-market-business/import-as-cash-flows`). Deliberately did NOT rename the
legacy data source itself - `lib/db/us-trading-capital.ts`,
`UsTradingCapitalEntryRow`, the `us_trading_capital_entries` table, and the
"Imported from US Trading Capital" note text an import leaves on each
cash-flow row - since that's accurately naming the OLD tracker this
feature replaced, not the live page. `JournalIcon` also got renamed to
`TradingIcon` in passing: it's still used by Settings' "Trading" category
icon (unrelated to the Journal page, just reusing the glyph), so a name
tied to a now-deleted feature would've been a sitting trap for whoever
touches it next.

Verified: `tsc`/`eslint` clean, full vitest suite passing, `next build`
succeeds, and a full browser pass confirmed Breakouts/Pullbacks/Sectors'
"Add to Trade Log" still logs a trade Performance picks up, Performance's
strategy-results table still renders, and `/us-market-business` serves
the renamed Capital Tracker with no broken links.

## 2026-11-27 - Net Worth's Change section as a real table

User asked specifically for the Change section (only) on Net Worth to be
a clear tabular layout. It was already visually grid-like (a CSS
`grid-cols-[auto_1fr_1fr]` mimicking a table), but not an actual `<table>`
element - swapped it for a real `<table>`/`<thead>`/`<tbody>` with "Value"/
"P&L" as proper column headers and "vs last month"/"vs last year" as row
headers, same bordered sub-panel wrapper and `ChangeCell` values unchanged.
Scoped to Net Worth only, per the ask - the other 3 dashboards' simpler
2-column (not 2x2) Change panels weren't touched. Live-verified at desktop
and mobile - reads clearly at both sizes. Full suite 435/435, `tsc`/
`eslint`/`npm run build` all clean.

## 2026-12-06 - Family Vault (insurance, bank/FDs, loans, documents, contacts)

Direct ask, verbatim: "Suppose my family if in future something happened
to me... they will not be able to track it... bring things at the same
place where with one simple login and password they have everything...
with the documents also. they can download and claim if any." Scoped via
AskUserQuestion: all four record types (insurance/bank & FDs/loans/
documents & contacts), real file upload per record, and a dashboard
reminder for upcoming due dates - all confirmed.

**Shared, not per-user - a deliberate break from this app's dominant
convention.** Every other table in `lib/db/*` is scoped `user_id =
auth.uid()` so each account only sees its own rows. Family Vault does the
opposite on purpose: `vault_items`/`vault_contacts`/`vault_documents`
(migration `0023_family_vault.sql`) have no `user_id` column at all -
`created_by_user_id` is audit-only (who added/last touched a row), never
an access boundary. Both of this app's two accounts see every record
regardless of who added it, which is the entire point: a family member
who never touched the app should be able to log in and find everything.
RLS policies reuse the existing `is_allowed_user()` function (same one
`app_settings`/`quotes`/`sector_map` already use) - worth noting these are
effectively defense-in-depth rather than the real enforcement, since
`lib/db/config.ts`'s service-role client bypasses RLS anyway; the actual
"sharing" happens because every query in `lib/db/vault-*.ts` is
unconditionally unscoped.

**One table + category column, same as `life_entries`.** `vault_items`
holds insurance/bank_account/loan in one table with a `category` column,
reusing columns with a per-category meaning (`sub_kind`, `amount_primary`/
`amount_secondary`, `due_date` - fully documented on `VaultItemRow` in
schema-types.ts) rather than three near-identical tables. `category` is
immutable once created - the API route refuses to let it change, since
`sub_kind`'s valid set and what the amount/due-date columns mean are all
tied to it.

**Policy/account/loan numbers are encrypted at rest, revealed only on
request.** `lib/vault/encryption.ts` wraps a new generic
`lib/crypto/aes-gcm-field.ts` factory (AES-256-GCM via Web Crypto) keyed
by its own `VAULT_ENC_KEY` env var - separate from the pre-existing
`TOKEN_ENC_KEY` (Zerodha access token, now refactored onto the same
factory) so either secret can be rotated independently. The plaintext
value never appears in the item's own API response or the page's initial
HTML: `identifier_enc` is the only thing ever returned by GET/list, and
`app/api/vault/items/[id]/reveal/route.ts` is the one route that decrypts
it, called only when someone explicitly clicks "Show" - masked as "••••
••••" until then.

**Documents live in Supabase Storage, not Vercel Blob.** `.env.example`
already listed `BLOB_READ_WRITE_TOKEN`, but a repo-wide search found
`@vercel/blob` isn't actually installed or imported anywhere - so Vercel
Blob was never a real option here. `lib/vault/storage.ts` uses a private
Supabase Storage bucket instead (auto-created idempotently), with
downloads only ever handed out as 60-second signed URLs through the
session-gated `app/api/vault/documents/[id]/download` route - never a
public or long-lived link. Local dev without Supabase falls back to a
temp-dir on disk, same split every other `lib/db/*` module already uses.
Deleting a vault item deletes its attached documents' blobs and rows
first (`deleteVaultItem` in `lib/db/vault-items.ts`) rather than relying
on the DB's `on delete cascade` alone - that cascade only removes the row,
never the storage blob, which would otherwise leak forever; the local
JSON store has no cascade at all, so without this an item deleted in dev
mode would silently orphan its attached files on disk.

**UI**: new `/vault` page, standalone Sidebar nav entry (own `VaultIcon`,
between Personal Space and Settings - not inside Scanner/Trading/
Investment/Journals, since this is shared family data, not any one
account's trading or reflection). Tab bar: Insurance / Bank & FDs / Loans
/ Documents & Contacts, same tab-bar pattern as Personal Space. Each
record's identifier field is masked by default with an inline "Show"
toggle; document upload/list/download/delete is inline per record, reused
as-is for the standalone "other documents" pile (a will, property papers -
no `vault_item_id`). Dashboard gets a new "Coming up (Family Vault)" card
(`getUpcomingVaultReminders`, scans every category's shared `due_date`
column, not insurance alone) - renders nothing when nothing's due, same
as this app's other optional dashboard cards.

Verified: `tsc`/`eslint` clean, full vitest suite (514/514 after adding a
cascade-delete regression test), `next build` succeeds, and a full local
browser pass (Supabase env vars overridden to force local-store mode for
this run only, not committed) confirmed: creating an insurance record,
revealing its real identifier, uploading a PDF, downloading it (correct
content-type), deleting the document, deleting the item, the Documents &
Contacts tab, and the dashboard reminder widget all work with no console
errors. Still to do before this reaches production: the user runs
`supabase/migrations/0023_family_vault.sql` against their real Supabase
project, and `VAULT_ENC_KEY` gets configured on Vercel the same way
`TOKEN_ENC_KEY`/`LOGIN_USERS` were.

## 2026-12-06 - Sidebar: Family Vault gets its own labeled section

Direct feedback: "the left side bar is not logically arranged. Group it
into a meaningful category." Family Vault had been added as a bare
standalone item (same tier as Dashboard/Settings) sitting between the
Journals section and Settings - every other group in the sidebar
(Scanner/Trading/Investment/Journals) has a renameable section label, so
Family Vault was the one visual exception, floating without a heading.
Fixed by giving it the same treatment: a new "Family" section label
(renameable via the same pencil-icon pattern, `nav_vault_label` on
`user_settings`, defaulting to "Family" - migration `0024_nav_vault_label.
sql`). Dashboard and Settings remain the only two true anchors (top and
bottom, no label), unchanged.

## 2026-12-07 - Fix: LOGIN_USERS stored plaintext passwords; Personal Space: Financial Plan, Next Actions, Habits

**Security fix.** Found while auditing the login flow after reconnecting
this session with the app's real, current state (it had diverged
significantly from an earlier session working on a stale checkout - see
the session's own notes, not duplicated here): `LOGIN_USERS` stored the
actual plaintext password for both accounts (`lib/auth/login-credentials.
ts` only hashed each side transiently, at verify-time, for timing-safety -
never at rest). Anyone who could read the env var - Vercel dashboard
access, a `process.env` dump, a backup - would see the real password.

- New `lib/auth/password.ts` - `hashPassword`/`verifyPassword` on Node's
  built-in `scrypt` (no new dependency), random salt per password,
  timing-safe compare, self-describing `scrypt:<salt>:<hash>` stored
  format.
- `LOGIN_USERS` now stores `username:scrypt:<salt>:<hash>` pairs instead
  of `username:password` - a deliberate breaking format change (a
  plaintext fallback would just keep the vulnerability alive as an
  option). `verifyLoginCredentials` still runs a dummy `verifyPassword`
  call for an unknown username, so response timing doesn't leak which
  usernames are configured.
- Updated `.env.example`, `lib/auth/login-credentials.test.ts` (now hashes
  real test passwords via `hashPassword` rather than storing plaintext
  even in test fixtures), and added `lib/auth/password.test.ts`.
- Generated fresh hashes for both accounts and put them in this session's
  own `.env.local` for local testing - the production `LOGIN_USERS` value
  on Vercel needs the user to regenerate and paste in their own.

**Personal Space, per the user's explicit ask** ("list down your
thoughts, your financial plan, your personal life plan, your habit and
what to do next type plan... make a 10/10 level personal space section").
Audited the existing tabs first (Home/Travel/Books/Wishlist/Dream/Life/
Things to Experience/Year in Review) - found two tabs the ask genuinely
has no home in (a written financial plan, and daily/weekly habits), while
"next steps" and "personal life plan" are a decent fit for small
extensions rather than new concepts:

- **Next Actions** (new `LifeEntryCategory`) - a todo list (priority +
  due date + done), reusing `life_entries`'s existing polymorphic table
  and every existing form/list/API-route code with zero new columns and
  zero new migration - exactly the "one table + a category column"
  pattern this table already follows for its other 5 categories.
- **Financial Plan** (new `LifeEntryCategory`) - same reuse (target
  amount via the existing `cost` column, relabeled "Target amount (₹)"
  for this category only; target date; done = achieved). Its tab also
  shows a "Where you stand right now: ₹X combined net worth" banner,
  reusing the exact same Mutual Funds + NPS aggregation `app/(app)/
  net-worth/page.tsx` already computes - read-only context, not linked to
  any one goal, since guessing which rupee counts toward which goal isn't
  reliable enough to automate (a goal titled "Build an emergency fund" and
  one titled "Reach 1 crore net worth" don't share a "current" number).
- **Habits** (genuinely new feature - a one-shot `done` flag doesn't fit
  something tracked over time) - new `habits` + `habit_completions`
  tables (migration `0025_habits.sql`), `lib/habit-stats.ts` (pure,
  tested: current streak, best streak, a 30-day/4-week completion rate
  clamped to the habit's own `created_at` so a brand-new habit isn't
  penalized for days before it existed), `lib/db/habits.ts` (archive
  rather than hard-delete, so streak history survives), 3 new API routes,
  and a `HabitsView` with a clickable 7-day/6-week strip per habit.
- Reusing `life_entries` meant the existing generic code picked up the
  two new categories for free in several places not touched directly:
  the "Coming up" panel now surfaces upcoming Next Action due-dates and
  Financial Plan target dates; universal search indexes both; Year in
  Review's per-year/all-time stats include them. Each of these had its
  own `Record<LifeEntryCategory, string>` label map that needed the two
  new keys added - TypeScript's exhaustiveness check on that type caught
  every one of them (`PersonalSpaceTabs.tsx`, `PersonalMemoriesPanel.
  tsx`, `YearInReviewView.tsx`, `search-data.ts`) during `tsc --noEmit`,
  so none were missed silently.
- `app/api/life-entries/route.ts`'s `VALID_CATEGORIES` allowlist needed
  the two new categories added explicitly (field-level validation in
  `shared.ts` was already fully generic).

Tests: `lib/auth/password.test.ts` (5 cases), `lib/habit-stats.test.ts`
(14 cases: streak counting including "today not done yet shouldn't zero
the streak," best-streak-isn't-necessarily-current, weekly-frequency
variants, completion-rate clamping). `lib/auth/login-credentials.test.ts`
rewritten to hash real passwords instead of storing them in test
fixtures. Full suite 534/534 (up from 454), `tsc`/`eslint`/`npm run
build` all clean.

Live-verified: logged in with a newly-hashed password end to end;
created a Financial Plan goal and confirmed the net-worth banner reads
from real Mutual Fund/NPS data; created and completed a Next Action;
created a habit and toggled today's cell via the actual UI (not just the
API) - confirmed the streak/best-streak/completion-rate all update
correctly and persist across a page reload.

## 2026-12-07 - Sidebar: full drag-and-drop customization

Direct ask: "redesign my side bar to a top level having full
customisation freedom where i can place one section into other by
dragging dropping etc." Scoped first (two clarifying questions, both
answered before building): Dashboard and Settings stay fixed anchors
(top/bottom, never move); everything else is freely draggable, and the
layout saves to the account (same as every other sidebar setting) rather
than just this browser.

- Added `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities` (new
  dependency - hand-rolling accessible, cross-container drag-and-drop
  from scratch isn't a good use of time, and this is the actively-
  maintained modern standard, unlike the unmaintained react-beautiful-
  dnd). Confirmed no new vulnerabilities (`npm audit` - the pre-existing
  ones are all elsewhere in the dependency tree) and compatible with
  React 19/Next 16/Turbopack via a clean build.
- `lib/nav-layout.ts` (new, pure, no React - importable from server code)
  - the 10 draggable item ids, their href/label registry, `NavLayout`/
    `NavLayoutSection` types (declared in `schema-types.ts` to keep that
    file dependency-free, re-exported from here), `defaultNavLayout()`
    (seeds a user's first layout from the 5 pre-existing renameable
    labels, so an already-customized label like "Screener" carries
    over), and `isValidNavLayout()` (every known item appears in exactly
    one section - no duplicates, nothing missing, nothing unknown;
    section ids unique; empty sections allowed as placeholders).
- `user_settings.nav_layout` (migration `0026_nav_layout.sql`, nullable
  jsonb) - null means "compute the default," set once a user drags
  anything or edits a section. The old 5 `nav_*_label` columns/setters
  are superseded (their 5 API routes and setter functions removed - truly
  dead once the sidebar stopped calling them) but the columns themselves
  stay, read-only, purely to seed `defaultNavLayout()`.
- New `components/sidebar/` directory: `NavLayoutEditor.tsx` (the
  DndContext + cross-section drag logic - item drags move live between
  sections via `onDragOver`, same "multiple containers" pattern dnd-kit's
  own docs describe; section drags reorder via a single flat
  `SortableContext`; add/rename/delete-when-empty a section), `NavLink.
  tsx` and `MutualFundsTreeNav.tsx` (extracted unchanged from the old
  monolithic `Sidebar.tsx`), `nav-icons.tsx` (icon-component registry,
  kept separate from `lib/nav-layout.ts` so that file stays safely
  importable from server code without pulling in React components).
  `Sidebar.tsx` itself is now much thinner - header, search, market-
  regime panel, the two fixed anchors, user menu - delegating the
  customizable middle section entirely to `NavLayoutEditor`.
- Collapsed sidebar mode and the mobile drawer both render a plain flat
  read-only list (every section's items, in saved order) with no drag
  affordances - there's no room for drag handles at icon-only width, and
  reorganizing is a "sit down and arrange things" task, not a glanceable
  one.
- **Bug found and fixed while live-testing**: dnd-kit auto-generates an
  `aria-describedby` id from a module-level mount counter by default,
  which differs between the server's fresh render and a client that has
  already mounted a `DndContext` once before in the tab (e.g. after a
  client-side navigation) - a hydration mismatch, visible in the browser
  console on a reload. Fixed by passing a fixed `id="sidebar-nav-dnd"` to
  `DndContext`, which dnd-kit uses instead of the counter for exactly
  this reason.

Tests: `lib/nav-layout.test.ts` (11 cases - default-layout construction,
every validation rule). `lib/db/settings.test.ts` gained `resolveNavLayout`/
`setUserNavLayout` cases and lost the 3 now-dead per-label setter
describe blocks (the underlying renaming ability isn't gone - it moved
into the new section-rename UI, which calls `setUserNavLayout`, not the
old functions).

Live-verified end to end via real mouse-drag simulation (multi-step
pointer moves, not a single programmatic jump, so dnd-kit's distance-
based activation actually triggers): dragged "Sectors" from Scanner into
Trading - confirmed visually and that it survived a page reload; renamed
a section inline; added a new empty section (shows a "Drag an item here"
placeholder); deleted it; confirmed collapsed-sidebar and mobile-drawer
views still render correctly with no console errors post-fix. Full suite
544/544, `tsc`/`eslint`/`npm run build` all clean.

## 2026-12-08 - Watchlist, bulk actions, and a saved Alert Rule builder

Asked to rate the Breakouts/Pullbacks alerts experience "as a CEO of a top
financial analyst firm"; gave it 7/10 and named three gaps (no in-app
alert rule builder, no bulk actions/watchlist, no push notifications).
User chose to build the first two together; push notifications explicitly
deferred ("not sure yet - decide later" - not built).

Two real options existed for "alert rules" and both were rejected:
- Calling out to TradingView to create/edit a real alert there. TradingView
  has no supported public API for this (only unofficial, fragile
  endpoints), and even the `TradingView_MCP` tools available in this chat
  session are session-scoped to me, not reachable from the deployed app's
  server code at runtime.
- A polling/cron engine to evaluate rules independently. Vercel's Hobby-
  tier cron only runs daily, too coarse for near-real-time alerts.

Instead, a saved rule is a passive filter evaluated against alerts the
existing TradingView webhook has already ingested - `matchesAlertRule`
(`lib/alert-rules-match.ts`) is a pure, dependency-free function (market/
signal_type/grade/sector/industry equality, four optional min-thresholds)
with AND semantics and `null` meaning "any" for a field; it runs once per
row during the existing `getBreakoutsPageData()` assembly step, no extra
queries. It never creates or edits a TradingView alert.

New per-user tables (migration `0027_watchlist_alert_rules.sql`, RLS
scoped to `user_id = auth.uid()`, **not yet run on Supabase**):
- `watchlist_items` (`user_id, market, ticker, exchange, sector,
  industry, added_at`) - `lib/db/watchlist.ts`. Composite-key upsert
  (`user_id, market, ticker`), same idempotent-add pattern as
  `lib/db/notes.ts`'s `StockNoteRow`.
- `alert_rules` (`id, user_id, name, market, signal_type, grades[],
  sector, industry, 4 min-thresholds, enabled`) - `lib/db/alert-rules.ts`.
- `alert_reviews` (`user_id, alert_id, reviewed_at`) - `lib/db/alert-
  reviews.ts`. A separate join table rather than a column on `alerts`
  itself, because `alerts` has no `user_id` of its own (the table is
  shared across both accounts) and "reviewed" is inherently per-user.

UI:
- `components/trades/AddToButton.tsx`'s existing disabled "Watchlist
  (soon)" menu item (scaffolding left over from the earlier "Add to ▾"
  feature) is now a real optimistic toggle (flips immediately, reverts on
  a failed fetch, `router.refresh()` after success) - no new UI built for
  this, just wired up what was already there.
- `BreakoutsTable.tsx` gained row checkboxes and a bulk-action toolbar
  ("Add N to Watchlist", "Mark N reviewed"); a matching rule renders a
  gold `★ {name}` chip under the ticker (title-attribute lists every
  matching rule name if more than one); a reviewed row dims to
  `opacity-60`.
- Watchlist and Alert Rules became two new tabs inside the existing
  `BreakoutsTabs` (`/watchlist`, `/alert-rules` routes) instead of new
  sidebar nav items - the sidebar's `NAV_ITEM_IDS`/`isValidNavLayout`
  (see the 2026-12-07 entry above) strictly requires every item id to
  appear exactly once in a user's saved layout, and both real users
  already have a customized layout; adding new top-level items would
  need reconciliation logic for existing saved layouts that wasn't worth
  building for two tabs reachable from Breakouts/Pullbacks anyway.
- `AlertRuleForm`/`AlertRulesPanel` (create, edit, enable/disable,
  delete) and a plain `WatchlistTable` (live quote via `useQuotes`,
  remove via the same `AddToButton` toggle, no separate "Remove" button).

`BreakoutsPageData` gained `watchlistCount`/`rulesCount` for the two new
tabs' badges - both are free, derived from data (`watchlistKeys.size`,
`alertRules.length`) `getBreakoutsPageData()` already fetches for the
per-row lookups.

Tests: `lib/db/watchlist.test.ts` (4), `lib/db/alert-rules.test.ts` (3),
`lib/db/alert-reviews.test.ts` (4), `lib/alert-rules-match.test.ts` (8) -
idempotency, per-user isolation/scoping, AND-not-OR matching semantics,
null-threshold handling, disabled rules excluded from matching.

Live-verified against a local-store-mode dev server (Supabase env vars
blanked on the command line only, since migration `0027` hasn't run
there yet - `.env.local` untouched) with a disposable local-only test
login: created an "A-grade India" rule (Market=IN, Grade=A) via the real
form, confirmed it listed correctly on `/alert-rules`, then confirmed its
`★ A-grade India` badge rendered on every matching Breakouts row
(KALYANKJIL, BANKBARODA, SBIN - all IN/Grade-A). Full suite passing
(`lib/db/sector-backfill-orchestrator.test.ts`'s idempotency case is a
known pre-existing timing flake at the default 5000ms, unrelated to this
work - passes cleanly at `--testTimeout=20000`), `tsc`/`eslint`/`npm run
build` all clean.

**Not yet run on Supabase**: `supabase/migrations/0027_watchlist_alert_
rules.sql` - needed before this feature works against production data.

## 2026-12-08 - Design polish pass: typography, empty states, hierarchy, motion

Asked for a graphic-design score "as a top website designer." Screenshotted
8 real pages and scored honestly (7/10): strong serif+gold brand identity on
login that didn't carry into the app, plain-text empty states with no icon
across ~5 pages, a flat equal-weight Dashboard grid with no hero number, no
hover motion, and a Breakouts table that just got cut off on mobile with no
indication it was scrollable. Asked to push it toward a 10 - fixed every
item that was actually fixable without a visual rewrite:

- `PageHeader`'s title now renders in the login page's serif (`font-serif`,
  already defined as a CSS var but unused outside login) - one-line change,
  every internal page now carries the same identity as the login screen.
- Every remaining plain-text "nothing yet" block now uses the existing
  (but inconsistently-applied) `components/EmptyState.tsx` - Sectors' "no
  snapshot yet," Breakouts/Pullbacks' "no alerts match," Alert Rules' "no
  saved rules," Watchlist's "no tickers," and the NPS/Mutual Funds
  no-entries blocks. `EmptyState` already had the right look (dashed
  border, ✦ icon, fade-in) - about 10 other pages already used it, these
  were just missed when it was introduced.
- New `DashboardHero` (`components/dashboard/DashboardHero.tsx`): a single
  large serif number - total new signals this week across both markets -
  paired with the two market-regime dots, in a gold-wash band above the
  equal-weight card grid. Picked that specific number because it's the one
  "do I need to look at anything this week" answer the whole Dashboard
  exists to give; everything else on the page is detail underneath it.
- `.mj-card-hover` (`app/globals.css`, next to the existing `.mj-fade-in`/
  `.mj-scale-in` motion utilities, same `prefers-reduced-motion` guard)
  adds a 2px hover lift + border-brighten to all 6 Dashboard cards.
- New `components/ScrollHint.tsx` (`sm:hidden`, "↔ Swipe to see more
  columns") above the three widest tables (Breakouts/Pullbacks, Sectors,
  Watchlist) - on mobile a table that's cut off at the viewport edge with
  no visual cue reads as broken, not scrollable.

Deliberately not touched: this was a polish pass, not a rewrite - no new
dependencies, no changes to data/layout structure, no touching the Settings
page's density (it's a control panel, not a marketing page - density there
is appropriate, not a design flaw).

Re-verified live via Playwright against the same local-store dev server:
Dashboard hero renders correctly with the regime dots, Sectors/Watchlist
both show the new bordered-dashed empty-state treatment, the mobile
Breakouts screenshot shows the scroll hint above the table. Full suite
563/563, `tsc`/`eslint`/`npm run build` all clean.

Honest before/after (same rubric as the review that prompted this):
typography & identity 8→9, empty states 4→8, dashboard hierarchy 6→8,
motion 5→7, mobile 6→8. Data-table density and the login-vs-app visual
gap below the fold are real but would need an actual visual redesign
(new layout, not CSS polish) to move further - not claiming a literal
10/10, these were the fixes that didn't need one.

## 2026-12-08 - "What would a Zerodha tech lead do" infra hygiene pass

Asked to scope a Kite WebSocket real-time ticker and then "do the
infrastructure hygiene." The WebSocket plan was scoped but deliberately
not built - it needs a persistent process outside Vercel (serverless
functions can't hold a Kite ticker socket open for hours) and a new
hosting bill, which is a real infra commitment for a 2-person app to sign
off on, not a refactor to just ship. What follows is the hygiene that
needed no new accounts or architecture decisions:

- **Resumable-in-spirit sector backfill**
  (`lib/db/sector-backfill-orchestrator.ts`): the per-sector loop was
  fully sequential, each sector awaited before the next started - fine
  for Kite (its own shared rate limiter in `lib/rate-limiter.ts` already
  queues concurrent calls safely at 3/s) but needless serial wall-clock
  time for Yahoo/US, which has no limiter of its own, against the route's
  60s `maxDuration`. Switched to bounded-concurrency batches of 5
  (`Promise.all` per chunk) - cuts US wall-clock roughly 5x, costs
  nothing extra for Kite since its limiter paces things regardless of how
  many calls arrive at once. Each sector still writes its own bulk upsert
  the moment it's ready, so a request that times out mid-way has already
  persisted everything before that point - same idempotency guarantee the
  function already had, just reached faster.
- **In-memory cache for `listSectorMap`** (`lib/db/sector-map.ts`): nearly
  every page (Breakouts, Pullbacks, Sectors, Dashboard) reads this on
  every render; it only changes via one rare Settings action (confirming
  a sector's symbol). First attempt used Next.js's `unstable_cache` +
  `revalidateTag`, but that throws `"incrementalCache missing"` when
  called outside a live Next.js request - which the orchestrator above
  and every test in this suite do constantly. Replaced with a plain
  module-level `Map` + TTL, the same pattern `lib/use-regime.ts` already
  uses client-side - works identically in tests and at runtime, no
  framework dependency, and `setSectorSymbol` clears it immediately after
  a write so Settings shows the change right away. Added a small
  `registerTestCacheReset()` hook in `local-store.ts` so
  `__resetStoreForTests()` can't forget to clear a lib module's own cache
  and leak state between tests - sector-map.ts is the first registrant,
  any future in-memory cache can register the same way.
- **PWA**: `app/manifest.ts` + `app/icon.tsx`/`app/apple-icon.tsx`
  (generated via `next/og`'s `ImageResponse` - a gold "M" monogram on the
  app's own panel colour, `lib/app-icon.tsx`, no image file
  uploaded/hand-drawn) + two plain route handlers
  (`/api/pwa-icon-192`, `/api/pwa-icon-512`) the manifest's `icons` array
  points at, since the `icon` file convention's own URL is cache-busted
  with a query hash the manifest can't reference. `public/sw.js` is
  deliberately minimal - this app shows live-ish financial/personal data,
  so the service worker never caches pages or API responses, only
  `public/offline.html` (a tiny branded fallback) for failed navigations.
  Registered from a new `ServiceWorkerRegister` client component, guarded
  to production only (registering in `next dev` fights Fast Refresh for
  nothing).
  - **Bug found and fixed while verifying**: `proxy.ts`'s auth check
    redirected every unauthenticated request to `/login` with no
    allowlist for the new manifest/icon/service-worker paths - which
    would have broken the manifest (served as a login-page redirect
    instead of JSON), the browser tab icon, and the entire point of the
    offline fallback page (useless if fetching it also redirects to a
    login page that itself needs a network round trip). Added all of
    them to `PUBLIC_PREFIXES`, same mechanism `/login` and
    `/api/webhooks` already use.

Verified: `tsc`/`eslint`/`npm run build` clean, full suite 563/563, and a
live Playwright check confirming the manifest/icon `<link>` tags are
auto-injected, the service worker installs with zero console errors, and
(before the proxy fix) reproducing the 307-redirect bug first to confirm
the fix actually addressed it rather than assuming.

**Not done**: observability (Sentry or similar) - needs a new external
account/DSN only the user can create, so it's scoped but not wired up
until they decide whether they want it.

## 2026-12-08 - Mutual Funds: sidebar tree replaced with page tabs

Direct ask: "I do not like the tree hierarchy" for the Mutual Funds
sidebar item (the expand/collapse row with profiles nested under it,
indent line and all). Checked the nav registry
(`lib/nav-layout.ts`/`components/sidebar/NavLayoutEditor.tsx`) and found
`mutual_funds` was the *only* item special-cased for this tree rendering
- every other item, including Net Worth and NPS right next to it, is a
flat link. The tree wasn't a deliberate design choice so much as the one
place that inconsistency crept in.

Fix: "Mutual Funds" is now a flat sidebar link like everything else.
Switching between profiles (Self, spouse, ...) moved onto the
`/mutual-funds` page itself as an underline-tab row
(`components/mutual-funds/ProfileTabs.tsx`) - the exact pattern
Breakouts/Pullbacks/Watchlist/Rules already use for "a few named views of
one page," not a new UI invented for this. The tab row's own "+ Add"
inline form replaces the tree's.

Removed with it, since its whole reason for existing was the tree:
- `components/sidebar/MutualFundsTreeNav.tsx` (deleted) and its
  `mutualFundProfiles` prop threaded through
  `NavLayoutEditor`/`Sidebar`/`app/(app)/layout.tsx`.
- `listMutualFundProfilesEnsuringSelf` (`lib/db/mutual-fund-profiles.ts`)
  and its 2 tests - its docstring said outright it existed "for the
  shared layout's sidebar," which no longer needs a profile list at all.
  `/mutual-funds`'s own `ensureSelfProfile` fallback already guarantees
  "Self" exists the moment anyone actually visits the page, same as
  before. One fewer query on every single page load app-wide as a result.

**Bug found and fixed while verifying**: first pass used `a:has-text(...)`
Playwright selectors with `waitForLoadState('networkidle')`, which looked
like it passed but the second screenshot was actually a stale Dashboard
frame - the click wasn't navigating at all. Switched to `getByRole`
scoped to the tablist plus `waitForURL`, which exposed and then confirmed
the fix for the real flow: sidebar → flat link → tab row → add a second
profile → switch between tabs, all via real URL navigation.

Verified: `tsc`/`eslint`/`npm run build` clean, full suite (one
pre-existing sector-backfill timing flake unrelated to this, already
documented, confirmed passing at a higher timeout). Live Playwright:
sidebar now shows no chevron/tree, added a "Wife" profile via the new tab
row, switched between Self/Wife tabs, zero console errors.

## 2026-12-09 - Deep scan of all Supabase-touching code, then fixed what it found

Asked to deep-scan everywhere Supabase work had been done. The headline
finding: this app's `lib/db/*.ts` repos exclusively use
`getSupabaseServiceClient()` (the service-role key), and the Supabase
anon key is never used anywhere client-side - confirmed with a repo-wide
grep, zero hits. That means **every RLS policy across all 37 tables is
decorative** - the service role bypasses RLS unconditionally, so the
actual security boundary is 100% in application code: whether every
repo's update/delete call includes `.eq("user_id", userId)`. Audited that
directly (every `.update(`/`.delete(` call site across every `lib/db/*.ts`
file, not a sample) rather than trusting the RLS policies to be doing the
job their SQL text describes.

Found and fixed:

- **`resolveSupabaseUserId()` (`lib/auth/supabase-user-id.ts`) had two
  latent bugs**: `auth.admin.listUsers()` was called with no `perPage`,
  so it defaulted to Supabase's 50/page limit - harmless today at 2 real
  accounts, but a silent landmine if it ever needed a second page (it
  would stop finding existing users and start creating duplicate shadow
  `auth.users` rows for the same email). Raised to `perPage: 1000`,
  comfortably past any scale this app will reach, instead of building a
  full pagination loop for a problem this app's user count will never
  cause. Second: a race between two concurrent first-logins for the same
  brand-new email (two cold-started serverless instances both reaching
  "no existing user" at once) would have the loser's `createUser` throw
  `email_exists`/`user_already_exists` and crash the request instead of
  just using the winner's row. Now catches exactly those two error codes,
  re-fetches, and only re-throws a genuinely different failure. Added
  `lib/auth/supabase-user-id.test.ts` (5 cases, including the race) - this
  function had no test coverage before, since every other repo test in
  this codebase exercises the local-store fallback instead of mocking
  Supabase directly; this one has no local-store path (Supabase-only), so
  it needed its own `vi.mock("../db/config")`-based tests, a new pattern
  for this codebase worth reusing for the next Supabase-only function
  that needs one.
- **`app/api/auth/mock-login/` renamed to `app/api/auth/login/`.** The
  route's *content* was already rewritten to real username/password auth
  back when Google OAuth was dropped for the simpler LOGIN_USERS
  approach - only the folder name never caught up, so it still read as a
  placeholder/insecure endpoint to anyone (including a future me) scanning
  the routes. Updated the 3 remaining references
  (`components/LoginForm.tsx`, `lib/auth/dal.ts`, `lib/auth/session.ts`)
  and rewrote `session.ts`'s docstring, which still described the cookie
  as "standing in for real Supabase Google OAuth" - also stale, since
  Supabase Auth is never used for sign-in at all (confirmed above: no
  anon-key client exists). Trimmed one directly-contradicted README
  sentence too ("I'll then wire up real Google sign-in... and remove the
  mock-login code"); the rest of README's Google OAuth section is a
  separate, bigger piece of staleness (describes an abandoned plan,
  doesn't document `LOGIN_USERS` at all) flagged to the user rather than
  rewritten here.
- **`is_allowed_user()`'s mutable search_path** (the one real, zero-risk
  Supabase advisor finding) - pinned with `set search_path = public`,
  applied directly to the live project via migration
  `0028_pin_is_allowed_user_search_path.sql`, reconfirmed cleared via
  `get_advisors`.

**Re-assessed and left alone, not a bug**: `quotes.ts`'s update/delete
have no owner check, meaning either account can edit/delete any login-page
quote. Initially flagged this as inconsistent with every other table's
`user_id` scoping, but on reflection it's the same category as Family
Vault - a feature both household members are meant to jointly curate, not
private per-person data. Locking it to the original adder would be a
product regression (one person couldn't manage quotes the other added),
not a security fix, so left as designed.

**Deliberately not done**: rewriting all 73 RLS policies to use
`(select auth.uid())` instead of `auth.uid()` (the Supabase-recommended
performance pattern). It's real, but since RLS never actually runs in
this app's request path (service-role bypass, confirmed above), fixing it
changes a code path that executes zero times in production - not worth
the migration review burden right now. Worth revisiting only if this
app's Supabase access pattern ever changes to include an anon-key client.

Verified: `tsc`/`eslint`/`npm run build` clean, full suite 566/566 (5 new
tests, zero regressions), live Playwright confirmed login still works
end-to-end through the renamed route with no console errors.

## 2026-12-09 - Premium motion pass: page transitions, slides, count-ups

Direct ask: "make this website a premium website with some animation, slides etc."
Kept the earlier "no animation library" call (2026-12-08): everything is
React's built-in `<ViewTransition>` (Next 16 App Router, no config) plus CSS
and two tiny client components, so no new dependency and no bundle cost.

- Page transitions: `app/(app)/template.tsx` fades the old page out and the
  new one up and in. Sidebar/mobile top bar are named view-transition
  groups pinned still; the active nav's gold marker glides to the new tab.
- Dashboard prev/next week slides sideways (Link `transitionTypes`), cards
  rise in one after another (`.mj-stagger`).
- Dashboard hero is now a 3-slide carousel (`components/Carousel.tsx`,
  CSS scroll-snap, arrows, dots, swipe, keys, 7s autoplay that pauses on
  hover/focus): signals this week, business P&L, next Family Vault due.
- `components/CountUp.tsx`: headline numbers count up on first view
  (Dashboard, Net Worth, Mutual Funds, NPS, Business earnings).
- Charts wipe in left to right (`.mj-chart-reveal`), hero band gets a one-off
  gold sheen, richer card hover glow, press feedback, mobile drawer slide-in.
- All of it is off under `prefers-reduced-motion`.
## Personal Space premium upgrade (Journal, Travel, Habits, Books library)

Direct ask: each part of Personal Space should feel like the best site in
its segment - a Blogspot-style blog, a MakeMyTrip-level travel planner,
a top habit tracker, and books standing on real library shelves.

- **No migration.** Everything reuses existing columns. Journal posts are
  `life_entries` rows in the `life` category (title, note = body,
  category_tag = label, photo_url = cover, start_date = post date for
  back-dating). The "Life" tab is relabelled "Journal". Trips use the
  existing travel columns; an itinerary is read from the note ("Day 1: ..."
  lines). A dedicated `blog_posts` table (drafts, multiple labels) is a
  possible later step, not done here.
- **Journal body is a small Markdown subset** (`##`, `###`, `>`, `-`,
  `---`, `**bold**`, `*italic*`), parsed in `lib/personal-space/journal.ts`
  and rendered as React nodes - never raw HTML, so no sanitiser needed.
- **Library spines are generated, not fetched.** Cloth colour, height and
  band style come from a hash of the book; thickness from `total_pages`.
  No cover images from Open Library etc., so book titles never leave the
  app. Shelves are labelled compartments (status / genre / author).
- **Habits heatmap needs a year of completions**, so
  `recentCompletedPeriods` now covers 371 days (was 60).
- **Styles live in `components/personal-space/personal-space.css`**,
  imported by the Personal Space page only, to stay clear of the motion
  work in `app/globals.css` (PR 30). Plain CSS, no animation library.
- Branched from master, not PR 30: the two don't touch the same files.

Verified: `tsc`, `eslint`, `next build` clean; new helper tests pass;
full suite 581/582 run serially (`--no-file-parallelism`), the one failure
being the known flaky sector-backfill idempotency timeout. Run in
parallel, many unrelated tests fail with "Unexpected end of JSON input"
because test files share one temp store file - a pre-existing race, not
caused by this change.

## Personal Space round 2: bucket list, saved links, trip planner, Dream, Financial Plan

Direct asks: a visible way to add a bucket-list place; saving useful links
while planning; an advanced trip planner (per day: what, when, which
transport, fare, where to stay, links, automatic budget); and Dream and
Financial Plan "equipped with the best tools in their segment".

- **Still no migration.** Everything lives in existing `life_entries`
  columns:
  - Saved links: the `link` text column, one `Title | url` per line
    (`lib/personal-space/links.ts`). Only http(s) URLs are ever rendered.
  - Trip plan: JSON after a `---trip-plan---` marker at the end of the
    trip's `note` (`lib/personal-space/trip-plan.ts`); text before it stays
    the trip's notes. An older "Day 1: ..." text itinerary is converted into
    planner days when the trip is next edited. The trip's `cost` is set to
    the plan's total when the plan has costs.
  - Dream: `category_tag` = life area, `photo_url` = vision-board picture,
    `cost` = rough cost, milestones as `- [ ] step` lines in `note`.
  - Financial Plan: `cost` = target in today's money, `price` = saved so
    far, `category_tag` = goal type. Expected return and inflation are the
    user's own assumptions, kept in localStorage, not the database.
  A proper `trip_items` / `goal_contributions` table would allow
  per-item queries and history; worth it only if those are wanted.
- **A bucket-list place is just a trip with no dates**, as before; it now
  has its own button and form (no date fields), and "Start planning" turns
  it into a dated trip.
- **Goal health** compares saved vs a straight-line path from the goal's
  creation to its date (🟢 ≥90%, 🟡 ≥60%, 🔴 below). Goals under 30 days
  old show "Just started" instead of a misleading verdict. Required SIP uses
  monthly compounding with start-of-month contributions, matching common
  Indian SIP calculators. Labelled as estimates, not advice.

Verified: `tsc`, `eslint`, `next build` clean; full suite run serially
599/600 (the known flaky sector-backfill timeout); planner flow driven in
a browser (add trip → fill days → transport + stay → auto budget → card).

## Personal Space round 3: saving fix, simple/detailed planner, bucket folders, Home

- **Saving failures were schema drift, not code.** The live database was missing migration 0022 (extra books/life_entries columns) and its `life_entries_category_check` did not allow `financial_plan` / `next_action`, so inserts failed with PGRST204 / a check violation. Applied 0022 and the new `0029_life_entries_more_categories.sql` to production with Praveen's approval (2026-12-09). Lesson: check live columns in information_schema before assuming a migration file is applied.
- **Trip planner Simple vs Detailed** is a `detail` field inside the trip-plan JSON. New plans start Simple (time, what, ₹ per line); older plans open Detailed. Switching never drops data, Simple just hides the extra fields.
- **Bucket-list folders** use `category_tag` on travel rows (unused before), so no migration. Empty folders live in localStorage until a place goes in. Rename = PATCH every place in the folder; delete = places go back to "Unsorted", never deleted.
- **Home** is now a front page: an auto-playing glimpse carousel (one slide per section that has data, reusing `components/Carousel.tsx`, CSS-only Ken Burns / rise animations, off for reduced motion) and a "Coming up" agenda of every dated item (trip start, or return while away; target_date elsewhere; journal posts and past trips excluded), grouped Overdue / Today / This week / This month / Later. Pure helpers in `lib/personal-space/agenda.ts`.

## 2026-12-09 - Books: year read, with back entries

- Praveen wants to see which books he read each year, and to log older books. The read date reuses `books.finished_at` (timestamptz, already live), so no migration.
- Flexible precision: year only, month and year, or exact day. Stored at 12:00 UTC (same calendar day in India and the US); the precision is encoded in the time (`12:00:01.001` = year only, `12:00:02.002` = month). Anything else, including the app's old automatic timestamps, is an exact day read in IST. Helpers and tests in `lib/personal-space/read-date.ts`.
- An explicit `finished_at` from the API always wins over the automatic "set once when finished" rule; future dates are rejected.
- Library gets an "Arrange by: Year read" option (one shelf per year, newest first, "Year not set" last) with a reading-by-year bar chart. Add book asks "When did you read it?" for finished books and has "Save & add another" (keeps status and year) for back-filling. Each book's detail has a "When I read it" editor.
- "On this day" memories skip books logged with only a year or month.

## 2026-12-09 - Whole-site premium pass, round 1 (headers, Dashboard, Mutual Funds, NPS)

- Praveen: the rest of the site should match Personal Space's premium feel, keeping every idea and all saved data. Done in rounds; round 1 is the shared shell plus the money pages.
- `PageHeader` is now a hero band (section eyebrow from the sidebar groups, 40px serif title, gold glow, faint emblem), so every page upgrades without per-page changes.
- Wealth chart (MF, NPS, Net Worth): gold gradient area, ₹ L / Cr axis (`lib/format-compact-inr.ts`) instead of raw "6000000.00", legend chips, no accidental scroll/zoom. NPS reuses the MF chart.
- Mutual Funds: goal tracker (default ₹50 Cr from the page's own "Aiming for 50 Crore"; goal, year and return kept per profile in localStorage), projected date at the current pace, monthly need for a chosen year, crore milestones; calendar-style monthly returns heatmap (that month's contribution removed, never across a gap); where the money came from (SIP / lumpsum / STP / other). Helpers in `lib/wealth-insights.ts`. NPS gets the heatmap and mix.
- Dashboard: "Family net worth" brief at the top (CountUp value, month change, XIRR, gain, 3-year sparkline, share by profile) beside a Personal Space "Coming up" list. `lib/net-worth-data.ts` is now shared by the Net Worth page and the Dashboard.

## 2026-12-09 - Premium pass, round 2

Direct ask: make the whole site as premium as Personal Space, plus Praveen's follow-ups (goal tracker SIP was wrong, sidebar not premium, upgrade Family Vault, rename anything with the names kept private).

- **Goal tracker SIP:** it averaged the last 12 months of money added, lumpsums included, so it overstated the monthly SIP. Now uses the latest month's `sip_amount` (`currentMonthlySip`, looks back up to 3 entries past a skipped month). Net Worth sums every profile's SIP + NPS. The SIP is also an editable field kept in localStorage, with "Use actual" to go back.
- **Rename pages:** Settings → General → Rename pages. Stored as `labels` inside `user_settings.nav_layout` (already per-user JSON, so no migration). Only known keys, max 40 chars. Sidebar, page headings and scanner tabs read them through `LabelsProvider`. URLs and the browser tab title don't change. Saving the sidebar layout keeps the names.
- **Sidebar:** gold monogram brand, regime card, icon tiles, gradient active pill, profile card. The global `a { color: gold }` rule beats Tailwind's layered utilities, so nav colours are set in `.mj-nav-link` CSS.
- **Family Vault:** "Family readiness" card (life/health cover, deposits, loans, yearly outgo, nominee %, what's due in 60 days) and redesigned record cards tinted by category.
- **Others:** Net Worth allocation donut + family goal; trading scorecard (win rate, payoff, profit factor, expectancy, equity curve) on both business pages; Breakouts/Pullbacks idea spotlight; Sectors leadership podium; Watchlist pulse + day % column; Settings system status strip.

## 2026-12-09 - "Prices updated" strip removed from page tops

Direct ask: "i do not want every where price updated lines showing which is coming in the top of almost all page". Removed `DataFreshnessStrip` from Dashboard, Breakouts, Pullbacks, Sectors and both business pages. It stays only in Settings, so the data-freshness details and the "Refresh now" button still have one home. Settings' System status strip also shows alert and price-source health.

## 2026-12-09 - Welcome quote, live quote, Words of the day

Direct ask: "a welcome message pop up when i sign in with beautiful quotes", "on dashboard ... live quotes which inspire me to progress", and "2 words to learn for today and its meaning ... option to use them in my own sentence".

- **Welcome popup** (`components/inspiration/WelcomeQuote.tsx`, mounted in the app layout): once per sign-in. LoginForm sets a sessionStorage flag on success; the popup clears it on open, so reloads and page changes never bring it back. Time-of-day greeting with the sign-in username as the name. Word-by-word reveal; closes with the button, ×, Esc or a click outside. Uses the same quote list as the login page (Settings → Quotes), falling back to the built-in starter set.
- **Live quote** (`LiveQuote.tsx`, top of Dashboard): a new quote every hour, picked by IST date + hour so every device shows the same one; "Inspire me again" flips ahead for that hour. Adds a "your day" bar (6 AM to 10 PM IST).
- **Words of the day** (`WordOfTheDay.tsx`): 2 words a day from a built-in list of 120 (`lib/inspiration/word-list.ts`, no dictionary API, nothing sent out). Picked by date from a fixed shuffle, so no repeats for 60 days. Sentences are saved as `personal_notes` rows with `page_ref = "word-of-day:<date>:<word>"`, so **no migration**; Personal Space hides them and search links them to the Dashboard. Word journal shows past words + sentences; streak counter.

## 2026-12-09 - Privacy button (hide amounts, keep %)

Direct ask: "just add a privacy button which hides my amount from everywhere and just keep % showing".

- **Button:** eye icon next to the theme toggle in the sidebar, and in the phone top bar. Shortcut Shift + H. Gold when on. Off by default.
- **Remembered per browser** in the `mj_privacy` cookie (not the database), so the root layout stamps `<html data-privacy="on">` on the server and figures never flash on reload. Until the mask has run once the content area is hidden.
- **How masking works:** `components/PrivacyMask.tsx` watches the rendered page and swaps any currency amount (`₹`, `$`, with L / Cr / K) for `₹••••`, in text and in `title` / `aria-label` tooltips. Real text is restored exactly when switched off. Works on every page with no change to each component, including SVG charts. JSX like `₹{n}` renders as two text nodes, so a bare number right after a currency symbol is masked too. Percentages, counts and dates never carry a currency symbol, so they stay.
- **Canvas charts** (lightweight-charts wealth chart) have no text nodes: their axis formatter is wrapped with `privateFormatter` and re-applied on toggle.
- **Inputs:** money number fields blur (sharp again while typing); % / year fields stay readable.
- **Opt-out:** `data-privacy-skip` on anything that isn't "my money" (the live USD/INR rate).
- Bars and chart shapes still show proportions, by design: like %, they don't reveal amounts.

## 2026-12-11 - Zerodha page (amounts, yearly target %, retain %)

Direct ask: a "Zerodha" section in the sidebar where each amount has a yearly target return % and a plan for how much of each year's earning stays in Zerodha, with "add new amount".

- **New table `zerodha_investments`** (migration 0031, additive, approved). One row per amount: name, amount, start year, years to plan, default target % and retain %. `year_plan` jsonb holds per-year overrides and the actual earning once known.
- **Maths** (`lib/zerodha-plan.ts`): earning = opening × target % (or the actual, when logged); kept = earning × retain %; the rest is "taken out"; closing = opening + kept. A loss comes fully off the capital, nothing withdrawn.
- **Status vs target:** green at or above target, amber within 80%, red below.
- **Combined table** adds amounts by calendar year; a finished plan is held at its final value so the total never drops just because one plan ended.
- **Sidebar:** sits under Trading after Indian Market Business. Saved sidebar layouts from before a page existed now get the missing page added next to its default neighbour (`withAllNavItems`), so the page shows up and layout saves keep validating.
- Modal is portalled to `<body>`: the page hero clips fixed-position children.
- **Net Worth** (follow-up ask: "whatever is the amount on the invested side at the beginning of the year to be added in my networth"): Zerodha counts as one entity whose value is the combined opening balance on 1 January of the current year (actual earnings where logged, else target). Amounts starting in a year count as put in that January; earnings taken out count as withdrawn the next January. Future years never count. Shared through `listNetWorthEntities`, so Net Worth, the Dashboard wealth brief and Personal Space's Financial Plan all include it.
- **Retain % changed (2026-12-11, Praveen's choice):** retain % is now a share of the ORIGINAL amount, not of the year's earning. ₹10L with retain 10% keeps ₹1L each year (capped at what the year earned); the rest of the earning is taken out. Earnings still grow on the balance. New amounts default to 10%.
- **Future start year in Net Worth (2026-12-11):** Praveen's first amount starts in 2027 and so was missing from Net Worth. An amount whose plan starts in a later year is already in Zerodha, so it now counts at its original amount (no earning) until its plan starts.
- **Plan for each year (2026-12-11, Praveen has a different target and retain % for each year):** the per-year grid in the add/edit dialog is now always open and shows each year's real %, not a hidden "override" box. A year's % is stored only when it differs from the default, so changing the default still moves the other years. The card shows "varies by year" ranges, and the Edit button reads "Edit / plan years".
- **India / US toggle (2026-12-11, approved new column):** `zerodha_investments.market` ('IN' or 'US', migration 0032, additive, default 'IN'). The page has an Indian Market ₹ / US Market $ toggle (`?market=US`). US amounts are saved and edited in dollars; "Show in ₹" (`&show=INR`) prices the whole plan at the live USD/INR rate (Yahoo USDINR=X via the server quote cache, `lib/usd-inr.ts`). The plan is linear in amount and actual earnings, so converting those inputs scales every figure exactly. Net Worth adds a "Zerodha US" entity in rupees at the live rate; if no rate is available it is left out rather than guessed.

## 2026-12-11 - Provident Fund page (EPF, EPFO-style interest)

Direct ask: a PF section under Long-term holdings, like Mutual Funds/NPS: your contribution, the company's contribution, the interest rate, interest month by month, how the PF does year by year, and withdrawals that are worked into the interest correctly.

- **Two new tables** (migration 0033, additive, approved on a decision card): `pf_entries` (month, kind = contribution / withdrawal / opening_balance, employee + employer amounts, withdrawal amount, note) and `pf_interest_rates` (user's own rate per financial year). RLS like every other private table. Interest is never stored; it is recomputed from the entries.
- **Maths (Praveen chose the EPFO method)** in `lib/provident-fund.ts`: interest each month = running balance × rate / 12; a month's contribution earns from the next month; a withdrawal comes out before that month's interest (so it stops earning in its own month) and is split between the two shares in proportion; an opening balance earns from its own month; the year's interest is added to the balance at the end of March. A withdrawal larger than the balance is capped (first from the balance, then from interest earned so far) and flagged.
- **Rates:** built-in EPFO declared rates (FY 2001-02 to FY 2025-26 = 8.25%); later years use the latest rate marked "expected" until EPFO declares one or the user sets their own in the rate editor.
- **Value shown / Net Worth:** balance plus interest earned so far this year (not yet in the passbook). PF joins Net Worth, the Dashboard brief and Personal Space through `listNetWorthEntities`, kind "provident_fund" (tag "EPF").
- **Page:** hero (balance, shares, interest, withdrawn, where it came from, balance chart), interest month-by-month bars, year-by-year stacked bars, year table (rate and growth colour-coded), month table per FY with editable entries, and an "If you keep going" projection (same maths, yearly raise %). "Repeat for N months" adds a run of identical contributions in one save.

## 2026-12-11 - Faster app opening

Direct ask: "App is opening slow. Can you make it fast". Measured with a local copy whose fake database adds 150 ms to every call (the real Washington-to-Tokyo delay) and counted how many calls each page has to wait for one after another.

- **Server region back to Tokyo (`vercel.json` `regions: ["hnd1"]`).** Production was answering from `iad1` (Washington, seen in the `x-vercel-id` header) while Supabase is in Tokyo, so every database wait cost ~150 ms. The Dec 9 region change was never merged. Tokyo is also closer to India than Washington. Nightly backup cron is unaffected.
- **Session check runs alongside the page's reads** (`loadForSession` in `lib/auth/dal.ts`). Reads start from the signed cookie while `verifySession()` checks `auth_sessions`; nothing is returned (so nothing renders) until that check passes, and a signed-out session still goes to /login. Used by the app layout and the main pages.
- **Mutual fund entries in one query** for Net Worth / Dashboard / Personal Space (`listMutualFundEntriesByProfile`), instead of waiting for the profile list and then one query per profile. Mutual Funds page reads the profile and the profile list together.
- **Login page** reads session, settings and quotes together; the starter-quote seed check only runs when there are no active quotes (same result as before).
- **Settings** no longer waits for the sector-map seed check before everything else.
- **Service worker navigation preload**: the installed app starts fetching the page while the worker wakes up. Offline page unchanged; still no data caching.
- Result (fake 150 ms database): Dashboard 502 -> 363 ms, Settings 811 -> 518 ms, Personal Space 645 -> 345 ms, Login 489 -> 170 ms; with the Tokyo region each wait drops to a few ms.
- Not done: the quotes table holds every quote twice (90 rows = 45 x 2, likely two first-ever logins seeding at once) - data change, needs Praveen's yes. dnd-kit still loads with the sidebar (~23 KB). `auth_passwords` missing from the backup table list (test already fails on master).

## 2026-12-11 - NPS redesign: withdrawals, planner, cartoons

Direct ask: "deep dive NPS and make an accurate withdrawal section inside. Redesign NPS with animated cartoons and interactive pages."

- **Tabs:** Overview / Growth / Withdrawals / Planner (`components/nps/NpsTabs.tsx`), open tab kept in the URL hash (`/nps#planner`), sliding gold pill, arrow-key navigation, only the open panel rendered. Not sticky: sticky inside `.mj-app-content` (overflow clip) landed on top of the first card on phones.
- **Cartoons:** inline SVG + CSS only (`components/nps/Cartoons.tsx`, `nps.css`): piggy bank with a sapling and falling coins (Overview), money tree that fills out as today's value nears the projected corpus (Growth), two jars filled to the cash / pension split (Planner), small animated rule badges. All decorative (`aria-hidden`), no amounts inside the SVGs, every animation behind `prefers-reduced-motion: no-preference`.
- **Rules** (`lib/nps-withdrawal.ts`), PFRDA amendment notified 16 Dec 2025: exit at 60 (or 15 years, All Citizen) non-government up to 80% cash / 20% annuity, government 60/40; corpus <= Rs 8 L all cash; Rs 8-12 L Rs 6 L now + rest via SUR over 6+ years (or the split); premature exit 20/80, all cash up to Rs 5 L; partial withdrawal 25% of own contributions (since the last one), before 60 at most 4 and 4 years apart, after 60 any number 3 years apart; Tier II free. Tax: cash up to 60% of corpus tax-free, above that at slab, pension taxed yearly, partial withdrawal tax-free. SUR / extra-20% tax still awaits CBDT clarification - labelled in the UI.
- **New column `nps_entries.withdrawal_kind`** (migration 0035, additive, nullable, check partial / tier2 / exit / other; Praveen approved on a decision card). The API only writes it when the client sends it, and clients only send it when there is a withdrawal (or one is being cleared), so plain contribution saves work even before the migration is applied.
- **Recording a withdrawal** (Withdrawals tab): if the month exists only its withdrawal, type and value change (the SIP stays); otherwise a month with nothing put in is added. Net invested, gain, XIRR, monthly returns, Net Worth and projections all recompute from the rows, unchanged maths (`buildNpsView` already netted withdrawals and treats them as XIRR inflows).
- **Planner inputs** (birth month, account type, exit age, return, monthly amount, yearly raise, annuity rate, slab, inflation, own share %) are what-if assumptions kept in localStorage `mj.nps.plan`, not in the database. Without a birth month the page assumes age 35 and says so. Pension = annuity x rate / 12 (plain life annuity); every figure is labelled an estimate.
- Removed the old "If you retired today" box and the separate overview card (replaced by the Overview hero and the Planner). `computeRetirementPensionEstimate` stays in `lib/nps-stats.ts` (tested, unused by the page).

## 2026-12-11 - NPS sapling replaces the piggy bank

- Praveen asked to swap the pig for a small sapling that grows each month he adds money and shows fruit.
- Growth rule (`plantGrowth` in lib/nps-withdrawal.ts): each month with money added grows by its size vs his usual (median) contribution, clamped 0.5 to 2 leaves; a withdrawal month drops 1 leaf. Fully grown at 120 leaves (10 years of SIPs).
- Stages: seed, sprout (<12), sapling (<36), young tree (<72), tree (<120), big tree.
- Fruit: 1 per 5% gain on net invested, max 16, none when at a loss.
- The newest leaf glows when this month has money added. Inline SVG + CSS only; animations off under reduced motion.

## 2026-12-11 - Mutual Funds redesign: funds, SWP, planner

Direct ask: make Mutual Funds like the NPS redesign: an Overview, an "invested funds" section that tracks each fund, a Withdrawal section with how much SWP the current portfolio can pay, and an animated Planner showing growth and an SWP that doesn't deplete the money, with advanced maths.

- **Tabs** Overview / Invested funds / Withdrawal / Planner (`components/mutual-funds/MfTabs.tsx`), same pattern and `nps-*` classes as NPS, hash URL (`/mutual-funds?profile=..#planner`). Family profile tabs stay above.
- **Overview** keeps everything that was there (wealth chart with Nifty benchmark, goal tracker on the real latest SIP, returns heatmap, contribution mix, monthly records) under a new hero with a rolling snowball cartoon (bigger on a log scale towards ₹50 Cr, 1 coin per year invested, 1 sparkle per 10% gain) and three teaser cards. Old `MutualFundDashboard.tsx` removed.
- **New table `mutual_fund_holdings`** (migration 0036, additive, per profile; Praveen approved on a decision card): scheme name, AMFI code, fund house, category, direct/regular, SIP + day, total put in, units, typed value, last NAV + date, start, status, notes. It never feeds the monthly totals, Net Worth or XIRR; it only drives the Invested funds tab and the fund mix used for tax. Listing tolerates the table not existing yet. Added to the backup list.
- **Live NAV**: server-side from api.mfapi.in (free AMFI data) via `/api/mutual-fund-nav` (search + latest) and `/api/mutual-fund-holdings/refresh-nav`; auto-refresh once a session when a NAV is older than ~1.5 days. Failures just keep the last NAV. No new CSP host (browser never calls it).
- **SWP maths** (`lib/mf-swp.ts`, tested): the monthly record is turned into a synthetic NAV + FIFO lots (`unitize`), so a withdrawal splits into own money / short / long-term gains like the tax rules. Tiers: "for ever" (keeps buying power after inflation), "lasts exactly N years" (inflation-rising, binary search), classic 4%. Odds from 400 seeded Monte Carlo paths (log-normal yearly returns, volatility from the fund mix: equity 16, other 12, debt 4), plus a bad-start test (-20%, -10%).
- **Tax** (verified Dec 2026, unchanged by Budget 2026; Income-tax Act 2025 renumbers only): equity STCG 20% (<=12 m), LTCG 12.5% above ₹1.25 L a year; international/gold/35-65% hybrids 12.5% after 24 m, slab before; debt bought after Mar 2023 at slab. 4% cess; surcharge and 87A left out and labelled.
- **Planner**: SIP (default real latest SIP) with yearly raise, then an inflation-rising SWP; scenarios (-3/+3 points), required SIP if the money runs out, SIP-raise comparison, play button that walks a cursor through the years with the money tank filling and draining. Assumptions in localStorage `mj.mf.plan.<profileId>`.
- Motion is CSS only, all behind `prefers-reduced-motion: no-preference`; the Play button hides under reduced motion. Cartoons carry no amounts, so privacy mode needs nothing new.

## 2026-12-11 - Mutual Funds simplified

Praveen: "remove the invested fund section. also the withdrawal section looks very complicated ... make it simple which is generally used in todays indian market".

- **Invested funds tab removed** (UI, API routes, NAV lookup, holdings code). The `mutual_fund_holdings` table (migration 0036) stays in the live database, empty and unused, and stays in the backup list; dropping it is a database change and needs his yes.
- **Withdrawal tab is now the standard Indian SWP calculator** (the Groww / ET Money / AMC-site shape): total investment (defaults to today's value), withdrawal per month (defaults to 4% a year), expected return p.a., time period; answers total investment, total withdrawal, final value, plus a chart and a year-by-year table. Fixed monthly amount, no inflation step-up, no tax engine, no Monte Carlo; a one-line tax note stays. Quick picks for 4% / 6% / 8% a year.
- Tax-lot (FIFO) and holdings maths removed from `lib/mf-swp.ts`; the Planner (step-up SIP, inflation-rising SWP, odds, scenarios) is unchanged.
## 2026-12-11 - Net Worth redesign (tabs, money city, plain-language breakdown)

Praveen asked for the Net Worth section to match the new NPS / Mutual Funds look: simple, elegant, self-explanatory, informative.

- Three tabs in the NPS/MF pattern (`components/net-worth/NwTabs.tsx`, nps.css pill): **Overview** (headline total, chips, 4 stat tiles, share strip, "money city" cartoon, *What changed*, 3 teaser cards), **Where it sits** (one card per kind of savings with a plain "what this is" line, trend line, money in / markets added / XIRR / this month; family members inside Mutual funds; the exact-figures table), **Growth & goal** (wealth chart, year by year, family goal tracker, 4% rule card).
- Kinds of savings: all MF profiles together, NPS, PF, Zerodha India, Zerodha US (`computeNetWorthClasses`). Mutual funds' XIRR is pooled over the profiles' own flows; for one holding it is that holding's own XIRR, so Zerodha/PF stay "not tracked" exactly as before.
- *What changed* splits every move into "you put in" (change in money in) and "markets added" (change in gain). Per-holding moves (`entityMoves`) use the same forward-filled dates as the combined `vsLastMonth`, so they add up to it exactly (tested).
- Year by year (`netWorthByYear`): last month we have in each year, change split into money in vs markets. "Best market year" teaser ranks by rupees the markets added, not % (early years win % just from new money).
- Zerodha US: rate shown on its card (`data-privacy-skip`, it is not "my money"); when US amounts exist but no live rate, US stays out of the total (unchanged) and the page now says so. `listNetWorthEntities` returns `usd: { rate, leftOut }`.
- Money city (`MoneyCity.tsx`): one building per kind, height ~ sqrt(share), lit windows = gain / value, moon glow ~ XIRR. Only % in the SVG, so privacy mode has nothing to hide. Motion in `net-worth.css` behind prefers-reduced-motion.
- No database change. Removed `NetWorthDashboard.tsx` and `AllocationDonut.tsx` (only this page used them). Dashboard brief and Personal Space unchanged.

## 2026-12-12 - Speed pass 3 ("make it superfast")

Praveen: "I want the app should be working superfast." Follows PR 48 (Tokyo region, parallel auth + reads). No database change, no change to what any page shows.

- **Measured** with a fake Supabase (150 ms per call, counts one-after-another "waves") and by the JavaScript each page's HTML loads. Most pages were already 1 wave; Breakouts/Pullbacks were 8.
- **Breakouts/Pullbacks** (`lib/breakouts-data.ts`): reads grouped into 3 waves. The "last seen" cutoff is read first and its save runs alongside the lists (`startLastSeenAlertsBump` in `lib/db/settings.ts`); the page still waits for the save. Per-market RS / breakout lists start for each market the list can contain.
- **Mutual Funds**: entries come in the same trip as the profiles (`listMutualFundEntriesByProfile`). **Personal Space**: Year in Review's trade reads start with the rest. **Vault**: reads start alongside the session check (`loadForSession`). **Sectors**: seed check, constituents and their MRS run alongside the week/metrics reads.
- **Dashboard market snapshot** (live Kite/Yahoo) no longer holds up the page: it starts with the other reads and its card streams in behind a same-size skeleton.
- **USD/INR rate** (`lib/usd-inr.ts`): the last good rate is kept in Next's shared cache (`unstable_cache`, refreshed in the background every 5 min) so Dashboard / Net Worth / Personal Space / Zerodha US don't make a live Yahoo trip on every fresh server instance. A miss is never cached.
- **Sidebar**: drag-and-drop editor (dnd-kit) loads after the page is up (`components/sidebar/NavSections.tsx` shows identical static markup first). About 17 KB (gzip) less JavaScript before every page can respond.
- **Page transition** shortened from ~520 ms to ~310 ms (same fade-and-rise). Clicks are ignored while a transition runs, so the old length made every page change feel slower.
- Considered and **not done**: client router cache (`staleTimes.dynamic`) and hover prefetch, because a page revisited within the cache window could show figures from before an edit made on another page.

## 2026-12-12 - Settings redesign (tabs, cartoons, plain-language cards)

Praveen: "Compared to all the section, setting section does not seems so good. Work on that section."

- **Five tabs** in the NPS / Mutual Funds / Net Worth style (nps.css tab pill, URL hash keeps the tab): Overview, You & look (`#general`), Security (`#security`), Trading data (`#trading`, old `#market-data` still opens it), Backups & data (`#maintenance`). Old links (`/settings#security` from the recovery-code login, backup and vault-encryption redirects) keep working. When there is no hash, a result in the query string picks the tab (`?backup=ok` opens Backups, `?zerodha=` opens Trading data, and so on) so the message is seen.
- **Overview** = control-room cartoon, four jump cards with a status pill each, a 5-step safety checklist (own password, two-step on, vault encrypted, nightly backups OK, at most 5 signed-in devices) and the existing system-status strip.
- **One card per setting**: emoji badge, one plain sentence, a status pill, the controls; long print moved into "How this works" fold-outs. Cartoons per tab (palette, shield with a ring that fills to the safety score, satellite dish, safe with files dropping in). Plain SVG + settings.css, every animation behind prefers-reduced-motion: no-preference, all aria-hidden.
- **New "Look & feel" card**: theme (Dark/Light), hide money amounts (same switch as the sidebar eye), and an Animations row that reports the device's reduce-motion setting. Theme switching moved to `lib/theme-client.ts` so the sidebar button and this card stay in step.
- Small fixes on the way: `?error=` and `?uploaded=` results now show a message (they were silently ignored); site name / birth year saves return to the You & look tab.
- No database change; every form posts to the same routes as before.

## 2026-12-12 - Audit fixes (everything except backups)

Praveen, after the full-site audit: "Except backup fix all the issue".

- **Error screens**: `app/(app)/error.tsx` (themed, Try again + Go to Dashboard, focuses the message), `app/global-error.tsx` (own tiny palette per look from the `mj_look` cookie), `app/not-found.tsx`.
- **Pop-ups**: `components/DialogManager.tsx` handles every open `[role=dialog][aria-modal=true]` in one place: focus moves in on open (the dialog itself on touch screens, so the keyboard doesn't pop up), Tab stays inside, Esc presses the dialog's own Close button if its code didn't already close it, focus returns on close. Travel and Dream side panels gained `aria-modal`.
- **Screen readers**: content wrapped in `<main id="main">` with a Skip to content link; `scope="col"` on all table headers; sortable headers on Sectors and Breakouts are real buttons with `aria-sort` (they could not be sorted from the keyboard before).
- **Contrast**: light looks only (dark ones already passed). Classic light and Golden Sunrise muted, gold-light, pos, warn and neg text darkened to about 5:1; plain `text-gold` uses the readable gold on light looks. 9-10 px text raised to 11 px (Apple's minimum); dock labels stay 10 px like iOS tab bars.
- **Undo instead of confirm()**: `lib/toast.ts` + `components/Toaster.tsx`. All 18 deletes wait 5 s with "Deleting... Undo"; leaving the page counts as go ahead (same as the old box). The one-off US capital import keeps its confirm (not a delete).
- **Auto-hide amounts** (`components/IdlePrivacy.tsx`): privacy mode turns on after N quiet minutes or on return after N minutes away; Settings > Security picks N per device (default 5, or Never).
- **Vault numbers**: Show now needs the two-step code (or password when two-step is off), unlocking all numbers for 10 minutes via a signed `mj_vault_unlock` cookie tied to the sign-in; each view is logged and the previous view shown under the number.
- **Login**: show-password eye. Lockout counts also go to the database (`login_lockouts`) so they survive cold starts; without the table it quietly stays memory-only.
- **PWA**: manifest shortcuts (Net Worth, Breakouts, Personal Space, Vault); offline page follows the look and reloads itself when the connection returns. (The phone status bar already followed the look.)
- **Migration 0037** (`login_lockouts`, `vault_access_log`, RLS on, no policies): code works with or without it; vault views are only logged once it is applied.

## 2026-12-13 - Sector compass (Sectors page)

- Goal (Praveen): see which sectors are strong, which are turning, and which of his stocks sit in them.
- Live data check: only one sector board saved (27 Nov); 4 Dec and 11 Dec boards refused for a missing URL secret. Scanner alerts carry TradingView sector names ("Finance"), the board uses NSE index names ("Bank"), so no stock ever showed under a sector and every "Triggers" count was 0. The board's "PSE (PSU cos)" row never matched the map's "PSE".
- Built: `lib/sector-compass.ts` (stock-to-sector translation on top of `lib/sector-crosswalk.ts`, plus Defence/Auto industry rules and PSU bank tickers; four-box quadrant: RS sign x RS rising, using 1-week RS change or the board's rsUp flag on week one), `components/sectors/SectorCompass.tsx` (Leading / Improving / Weakening / Lagging boxes, tap a sector to see your scanner + watchlist stocks with chart buttons, "Leaders in strong sectors" list), board-name alias at webhook + read time. No DB change.

## 2026-12-13 - Sectors declutter

Direct ask: "the Sector page seems fully cluttered. make the page premium looking". Nothing removed, only reorganised. No database change.

- **What caused the clutter:** six blocks stacked on one page (compass, open sector, leaders list, leadership podium, a 19-column table, rotation grid) about nine screens long; the same "who is strongest" answer shown four times; table columns that were all dashes (price, traded value, triggers, period deltas are not in the sector board yet); grade, signal, watchlist and RS chips on every stock line; long legends always open.
- **Now:** a one-line answer on top (`lib/sector-summary.ts`: mood + leading count + strongest sector + how many of your stocks sit in strong sectors, with the Leading/Improving/Weakening/Lagging split), then four tabs in the Net Worth / NPS / MF style (nps.css, hash in the URL): Compass, Leaders, Ranking, History.
- **Compass:** only the four boxes; tapping a sector opens its details inside its own box, right under the chip (on a phone it used to open below all four boxes).
- **Leaders:** "Your stocks in strong sectors" (moved from the compass) beside the top-3 sectors and risers/fallers.
- **Ranking:** opens in a Simple view (rank, sector, stage, RS, RS change, places moved, RS rank path, 13W trend); Detailed adds the rest. Any column with no value on any row is left out and named in the "What do these columns mean?" fold-out. RS change period is a 4W/13W/26W/52W switch instead of four columns at once.
- **Stock lines:** ticker + chart button, one quiet line "Sector · Breakout · Grade A", RS on the right.
- India/US switch moved into the page header as a segmented control.

## 2026-12-13 - Final pass, part 1: Breakouts and Pullbacks removed

Praveen: "Breakouts and pullbacks sections now no more required."

- **Removed:** both pages and everything only they used (table, filter bar, side panel, spotlight cards, weekly chart, ticker-suggest and alert-review APIs), the Dashboard triggers card, signals slide and Prev/Next week arrows. Alert Rules went too: a rule only highlighted rows on those two pages, so on its own it did nothing.
- **Kept:** the TradingView webhook and every alert it stores (the sector compass still lists scanner stocks under their sectors), Sectors, Watchlist (now its own sidebar link), TV Alerts, and every table (`alert_rules`, `alert_reviews` rows stay and are still backed up). No database change.
- Dashboard hero slide 1 is now the market mood: both regimes in words plus the strongest sector. Old links (/breakouts, /pullbacks, /alert-rules and the installed-app shortcut) redirect to Sectors / Watchlist.

## 2026-12-13 - Final pass, part 2: clean-up and correctness

- **Backups:** `auth_passwords` (a password changed in Settings) was never in the backup list; added. Backups themselves stay off at Praveen's request.
- **Kite/Zerodha login removed:** provider, OAuth callback, instrument search, sector-symbol resolver, token encryption and `provider_session` access. India prices were already Yahoo-only. Dashboard India indices are now Nifty 50, Sensex and Nifty Bank from Yahoo; Midcap/Smallcap 100 (always "unavailable" without Kite) and the "Connect Zerodha" hint are gone. `KITE_*` and `TOKEN_ENC_KEY` env vars are no longer read; the `provider_session` table is left in place.
- **Money format bug:** `compactInr` / `shortRupees` trimmed zeros with `/\.?0+$/`, which also ate whole-number zeros, so ₹100 Cr showed as "₹1 Cr" (any amount of ₹100 Cr or more: MF goal and planner projections, chart axes). Fixed with `trimZeros`, tested.
- **Dead code:** knip-driven; unused helpers, icons, rate limiter, the old "new since last visit" cutoff; 30+ exports made file-local. `public/sw.js`, `scripts/*.mjs` and `@tailwindcss/turbopack` are knip false positives.
- **Tests:** Financial Plan maths (`lib/personal-space/finance.ts`) had none; added, including a month-by-month check of the retirement corpus. Slow sector backfill tests (3.6 s vs Vitest's 5 s default) get 30 s.

## 2026-12-13 - Final pass, part 3: Dashboard and polish

- **Dashboard order:** greeting + date, quote of the hour, family net worth + coming up, then four glance tiles (India business, US business, market mood, next Family Vault due), market snapshot, top sectors beside latest TradingView alerts, any further vault dues, and Words of the day last. The three-slide carousel went (it hid two of its three numbers at any time), and with it the separate Business earnings and Market regime cards, which repeated the tiles and the sidebar.
- **Phone:** the quote card hides its "Your day" bar under 640 px so net worth is reached sooner.
- **Hydration fix:** `useMarketRegimes` started from its client cache, so a component that hydrated after the cache filled (the Dashboard streams after the sidebar) disagreed with its HTML (React error 418, about 1 load in 3). It now always starts empty and applies the cache right after hydration.
- **Checks run:** 14 pages x 5 looks x desktop/phone (140 loads): all 200, no console errors, no sideways scroll. Privacy mode on every page: no amount left showing (the Zerodha tab counts are counts, not money). Server render 15-47 ms per page locally, about 200-280 KB gzipped JS per page.
- Supabase performance advisor: unindexed foreign keys / RLS initplan notes only; tables hold under 200 rows and the app reads with the service role, so no change.
- Removed unused CSS (gold sheen, donut animation).

## 2026-12-18 - App polish + fingerprint/face unlock
- Fingerprint/face (WebAuthn passkey) is an EXTRA way through step 2 of sign-in, only for accounts with two-step ON. Password is always asked first; app code + recovery codes unchanged. Turning two-step off deletes the phone keys. Adding one needs a current app code. Table auth_passkeys (migration 0039, NOT yet applied; before it exists the feature simply shows nothing). Lockout way out: recovery code, or delete rows in auth_passkeys.
- Manifest colours follow the chosen look (cookie); more shortcuts; launch_handler reuses the open window; (app)/loading.tsx gives an instant skeleton on navigation; offline page redesigned with auto-retry (cache mj-shell-v3).

## Money Tools page (Dec 18 2026)

Praveen: make the site more advanced; family money tools. New page `/money-tools` (sidebar: Investment > Money Tools), five tabs:

- **Goals**: many goals, each with a target, optional date, assumed return, and a source for "saved so far" (all family MF, one profile, or typed). Uses the REAL latest SIP (`currentMonthlySip`: latest month's SIP, no lumpsums/averages) unless the goal has its own monthly figure. Shows reach month and the monthly amount needed for the date.
- **Reminders**: own reminders (SIP/insurance/EMI/tax/other; monthly by day, or a date with quarterly/half-yearly/yearly/one-time) plus insurance premiums, loan EMIs and FD/RD maturities read from the Family Vault (`due_date` + `frequency`). Overdue / today / soon (warn-days) / later.
- **Tax**: per Indian FY from the trade log (FIFO closed lots) + MF withdrawals. Same-day trades shown apart (business income); STCG 20%, LTCG 12.5% above Rs 1.25 L, 4% cess; STCL offsets LTCG, LTCL only LTCG. MF gain is an ESTIMATE from monthly entries (value before withdrawal minus money in), treated long-term. US trades in dollars, not converted. Not tax advice.
- **Position size**: capital, risk %, buy, stop, target, max % in one stock, costs; US allows fractional shares. Saved in this browser only.
- **Reports**: `/api/reports/money?format=pdf|xlsx&fy=2026`. PDF via `pdf-lib` (standard font, so Rs instead of the rupee sign), Excel via exceljs, one sheet per section. Files carry real figures (privacy mode only masks the screen).

Migration `0038_money_tools.sql` (tables `money_goals`, `money_reminders`) is written but NOT applied; the page shows a yellow note and still works for the other tabs until it is. Both tables are in the backup list.
