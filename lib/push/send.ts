/**
 * Sends Web Push messages. Needs three Vercel env vars (see the PR):
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
 * Every function is best-effort and never throws: a notification failing
 * must never break an alert arriving or a page loading.
 */

import * as webpush from "web-push";
import { deleteSubscriptionByEndpoint, listSubscriptions } from "../db/push-subscriptions";
import type { PushMessage } from "./prefs";

export function isPushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function configure(): boolean {
  if (!isPushConfigured()) return false;
  if (!configured) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:admin@example.com",
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
      process.env.VAPID_PRIVATE_KEY as string,
    );
    configured = true;
  }
  return true;
}

/** Sends to every phone (of `userId`, or everyone) that has this message's type switched on. Returns how many were delivered. */
export async function sendPush(message: PushMessage, userId?: string): Promise<number> {
  try {
    if (!configure()) return 0;
    const subs = (await listSubscriptions(userId)).filter((s) => s.prefs[message.type]);
    const payload = JSON.stringify({ title: message.title, body: message.body, url: message.url, tag: message.tag });
    let sent = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 });
          sent++;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) await deleteSubscriptionByEndpoint(s.endpoint);
          else console.error("[push] send failed", status ?? err);
        }
      }),
    );
    return sent;
  } catch (err) {
    console.error("[push] sendPush failed", err);
    return 0;
  }
}
