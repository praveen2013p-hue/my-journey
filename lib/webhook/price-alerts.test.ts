import { beforeEach, describe, expect, it } from "vitest";
import { listAlerts, listTvInboxAlerts, countReplayableAlertsRaw, insertAlertRaw, markAlertRawProcessed } from "../db/alerts";
import { __resetStoreForTests } from "../db/local-store";
import { toTvInboxItem } from "../tv-inbox";
import { processWebhookQuickPath, replayFailedAlerts } from "./process";
import { __resetRateLimiterForTests } from "./security";

const SECRET = "test-secret-value";

function priceBody(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    type: "price",
    ticker: "SBIN",
    exchange: "NSE",
    price: "812.5",
    interval: "15",
    time: "2026-12-13T04:00:00Z",
    note: "Above 800",
    ...overrides,
  });
}

beforeEach(async () => {
  process.env.WEBHOOK_SECRET = SECRET;
  await __resetStoreForTests();
  __resetRateLimiterForTests();
});

describe("hand-set TradingView alerts (TV Alerts inbox)", () => {
  it("stores a price alert sent with the URL secret and shows it in the inbox", async () => {
    const result = await processWebhookQuickPath(priceBody(), "1.2.3.4", SECRET);
    expect(result.status).toBe(200);
    await result.deferredWork?.();
    const rows = await listTvInboxAlerts();
    expect(rows).toHaveLength(1);
    expect(toTvInboxItem(rows[0])).toMatchObject({ ticker: "SBIN", exchange: "NSE", market: "IN", price: 812.5, text: "Above 800" });
    // Never a Stage 2 scanner row.
    expect(await listAlerts()).toHaveLength(0);
  });

  it("rejects a price alert without the secret", async () => {
    const result = await processWebhookQuickPath(priceBody(), "1.2.3.4");
    expect(result.status).toBe(401);
    expect(await listTvInboxAlerts()).toHaveLength(0);
  });

  it("treats a JSON body with a ticker but no type as a price alert", async () => {
    const body = JSON.parse(priceBody());
    delete body.type;
    const result = await processWebhookQuickPath(JSON.stringify(body), "1.2.3.4", SECRET);
    await result.deferredWork?.();
    expect(await listTvInboxAlerts()).toHaveLength(1);
  });

  it("keeps a plain-text message when the URL secret is right", async () => {
    const result = await processWebhookQuickPath("SBIN broke 800", "1.2.3.4", SECRET);
    expect(result.status).toBe(200);
    await result.deferredWork?.();
    const [row] = await listTvInboxAlerts();
    expect(toTvInboxItem(row)).toMatchObject({ kind: "text", text: "SBIN broke 800", ticker: null });
  });

  it("still rejects plain text without a secret", async () => {
    const result = await processWebhookQuickPath("hello", "1.2.3.4");
    expect(result.status).toBe(400);
    expect(await listTvInboxAlerts()).toHaveLength(0);
  });

  it("hides a repeat of the same alert fired seconds later", async () => {
    for (let i = 0; i < 3; i++) {
      const r = await processWebhookQuickPath(priceBody(), "1.2.3.4", SECRET);
      await r.deferredWork?.();
    }
    const other = await processWebhookQuickPath(priceBody({ price: "830" }), "1.2.3.4", SECRET);
    await other.deferredWork?.();
    expect(await listTvInboxAlerts()).toHaveLength(2);
  });
});

describe("US exchange names and replay", () => {
  function usStage2(exchange: string) {
    return JSON.stringify({
      secret: SECRET,
      type: "stage2",
      ticker: "AMGN",
      exchange,
      price: "472.12",
      time: "2026-12-12 02:31",
      signal: "Weinstein Stage 2 pullback",
      grade: "C",
    });
  }

  it("accepts TradingView's BATS exchange as a US stock", async () => {
    const r = await processWebhookQuickPath(usStage2("BATS"), "1.2.3.4");
    await r.deferredWork?.();
    const rows = await listAlerts();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ market: "US", ticker: "AMGN", exchange: "BATS" });
  });

  it("replays an alert that failed before and counts it as fixed", async () => {
    const body = JSON.parse(usStage2("BATS"));
    delete body.secret;
    const id = await insertAlertRaw(body, true, null);
    await markAlertRawProcessed(id, "processing_error:Unrecognized exchange: BATS");
    expect(await countReplayableAlertsRaw()).toBe(1);

    expect(await replayFailedAlerts()).toEqual({ tried: 1, fixed: 1 });
    expect(await countReplayableAlertsRaw()).toBe(0);
    expect(await listAlerts()).toHaveLength(1);
    // Idempotent: a second replay finds nothing to do.
    expect(await replayFailedAlerts()).toEqual({ tried: 0, fixed: 0 });
  });
});
