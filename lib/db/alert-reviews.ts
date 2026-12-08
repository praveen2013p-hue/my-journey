/**
 * Repository for `alert_reviews` - backs the bulk "mark reviewed" action
 * on Breakouts/Pullbacks. `alerts` is shared data (no user_id of its
 * own), so review state is tracked per user in its own table rather than
 * a column on `alerts` itself.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";

/** Every alert id this user has reviewed, for a cheap per-row lookup on Breakouts/Pullbacks. */
export async function listReviewedAlertIds(userId: string): Promise<Set<string>> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("alert_reviews").select("alert_id").eq("user_id", userId);
    if (error) throw error;
    return new Set((data as { alert_id: string }[]).map((r) => r.alert_id));
  }
  const store = await readStore();
  return new Set(store.alert_reviews.filter((r) => r.user_id === userId).map((r) => r.alert_id));
}

/** Idempotent for already-reviewed ids - a bulk "mark reviewed" over a mixed selection never duplicates rows. */
export async function markAlertsReviewed(userId: string, alertIds: string[]): Promise<void> {
  if (alertIds.length === 0) return;
  const reviewed_at = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("alert_reviews")
      .upsert(
        alertIds.map((alert_id) => ({ user_id: userId, alert_id, reviewed_at })),
        { onConflict: "user_id,alert_id" },
      );
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const already = new Set(
      store.alert_reviews.filter((r) => r.user_id === userId).map((r) => r.alert_id),
    );
    for (const alert_id of alertIds) {
      if (!already.has(alert_id)) store.alert_reviews.push({ user_id: userId, alert_id, reviewed_at });
    }
  });
}

export async function unmarkAlertsReviewed(userId: string, alertIds: string[]): Promise<void> {
  if (alertIds.length === 0) return;
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("alert_reviews")
      .delete()
      .eq("user_id", userId)
      .in("alert_id", alertIds);
    if (error) throw error;
    return;
  }
  const idSet = new Set(alertIds);
  await mutateStore((store) => {
    store.alert_reviews = store.alert_reviews.filter(
      (r) => !(r.user_id === userId && idSet.has(r.alert_id)),
    );
  });
}
