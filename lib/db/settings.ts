import { sanitizeLabels, type CustomLabels } from "../custom-labels";
import { isLook, lookInfo, type LookId } from "../looks";
import { parseLayoutId } from "../tv-chart";
import { defaultNavLayout, isValidNavLayout, withAllNavItems } from "../nav-layout";
import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { AppSettings, NavLayout, UserSettingsRow } from "./schema-types";

export async function getAppSettings(): Promise<AppSettings> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("app_settings").select("*").eq("id", 1).single();
    if (error) throw error;
    return data as AppSettings;
  }
  const store = await readStore();
  return store.app_settings;
}

export async function updateSiteName(siteName: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("app_settings")
      .update({ site_name: siteName, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.app_settings.site_name = siteName;
    store.app_settings.updated_at = new Date().toISOString();
  });
}

const DEFAULT_USER_SETTINGS: Omit<UserSettingsRow, "user_id"> = {
  theme: "dark",
  timezone: "Asia/Kolkata",
  last_seen_alerts_at: null,
  birth_year: null,
  nav_long_term_label: "Investment",
  nav_scanner_label: "Scanner",
  nav_trading_label: "Trading",
  nav_journals_label: "Journals",
  nav_vault_label: "Family",
  nav_layout: null,
  updated_at: new Date(0).toISOString(),
};

export async function getUserSettings(userId: string): Promise<UserSettingsRow> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (data) return data as UserSettingsRow;
    const fresh = { user_id: userId, ...DEFAULT_USER_SETTINGS };
    const { error: insertError } = await supabase.from("user_settings").insert(fresh);
    if (insertError) throw insertError;
    return fresh;
  }

  return mutateStore((store) => {
    const existing = store.user_settings.find((u) => u.user_id === userId);
    if (existing) return existing;
    const fresh: UserSettingsRow = { user_id: userId, ...DEFAULT_USER_SETTINGS };
    store.user_settings.push(fresh);
    return fresh;
  });
}

async function patchUserSettings(
  userId: string,
  patch: Partial<Omit<UserSettingsRow, "user_id">>,
): Promise<void> {
  await getUserSettings(userId); // ensure a row exists
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("user_settings")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const row = store.user_settings.find((u) => u.user_id === userId);
    if (row) {
      Object.assign(row, patch, { updated_at: new Date().toISOString() });
    }
  });
}

/**
 * Saves a full-site look (lib/looks.ts): the base mode in `theme`, the look
 * id in the nav_layout JSON - no migration (the theme column only allows
 * dark/light).
 */
export async function setUserLook(userId: string, look: LookId): Promise<void> {
  if (!isLook(look)) throw new Error("Unknown look.");
  const current = resolveNavLayout(await getUserSettings(userId));
  await patchUserSettings(userId, {
    theme: lookInfo(look).mode,
    nav_layout: { ...current, look },
  });
}

export async function setUserBirthYear(userId: string, birthYear: number | null): Promise<void> {
  await patchUserSettings(userId, { birth_year: birthYear });
}

/**
 * `settings.nav_layout` if the user has ever dragged/edited the sidebar,
 * else a default seeded from the 5 `nav_*_label` fields below (DECISIONS.
 * md) - those fields have no setter anymore (superseded by
 * `setUserNavLayout`, which carries its own section labels), but stay on
 * the row so an already-customized label (set before this feature
 * existed) still seeds a user's very first layout correctly.
 */
export function resolveNavLayout(settings: UserSettingsRow): NavLayout {
  if (settings.nav_layout) return withAllNavItems(settings.nav_layout);
  return defaultNavLayout({
    scanner: settings.nav_scanner_label,
    trading: settings.nav_trading_label,
    longTerm: settings.nav_long_term_label,
    journals: settings.nav_journals_label,
    vault: settings.nav_vault_label,
  });
}

export async function setUserNavLayout(userId: string, layout: NavLayout): Promise<void> {
  if (!isValidNavLayout(layout)) throw new Error("Invalid sidebar layout.");
  // The sidebar editor only knows about sections; keep the private page names alongside them.
  const labels = sanitizeLabels(layout.labels ?? resolveNavLayout(await getUserSettings(userId)).labels);
  const { look, tvLayout } = resolveNavLayout(await getUserSettings(userId));
  await patchUserSettings(userId, {
    nav_layout: {
      sections: layout.sections,
      ...(Object.keys(labels).length ? { labels } : {}),
      ...(look ? { look } : {}),
      ...(tvLayout ? { tvLayout } : {}),
    },
  });
}

/**
 * Saves the TradingView chart layout that "Open my TradingView chart" opens
 * (a pasted chart link or bare id; empty clears it). Lives in the
 * nav_layout JSON like `look` - no migration. Returns the saved id, or
 * throws if the text isn't a layout link/id.
 */
export async function setUserTvLayout(userId: string, raw: string): Promise<string | null> {
  const trimmed = raw.trim();
  const id = trimmed ? parseLayoutId(trimmed) : null;
  if (trimmed && !id) throw new Error("Not a TradingView chart link.");
  const { tvLayout: _old, ...current } = resolveNavLayout(await getUserSettings(userId));
  void _old;
  await patchUserSettings(userId, { nav_layout: { ...current, ...(id ? { tvLayout: id } : {}) } });
  return id;
}

/** Saves your private page names (lib/custom-labels.ts). An empty object resets every name. */
export async function setUserLabels(userId: string, labels: unknown): Promise<CustomLabels> {
  const clean = sanitizeLabels(labels);
  const current = resolveNavLayout(await getUserSettings(userId));
  await patchUserSettings(userId, {
    nav_layout: {
      sections: current.sections,
      ...(Object.keys(clean).length ? { labels: clean } : {}),
      ...(current.look ? { look: current.look } : {}),
      ...(current.tvLayout ? { tvLayout: current.tvLayout } : {}),
    },
  });
  return clean;
}

/**
 * Returns the cutoff that was in effect *before* this call, then advances
 * `last_seen_alerts_at` to now — matching BRIEF.md §7.1's "New" badge rule:
 * the cutoff stays fixed for the session that first sees it, so call this
 * once per page view, not once per render.
 */
export async function bumpLastSeenAlerts(userId: string): Promise<string | null> {
  const { previousCutoff, saved } = startLastSeenAlertsBump(userId);
  await saved;
  return previousCutoff;
}

/**
 * Same as bumpLastSeenAlerts, but hands back the previous cutoff as soon as
 * it has been read, while the new one is still being saved - so a page can
 * use the cutoff without waiting for the write. Await `saved` before
 * finishing (it rejects if the save fails).
 */
export function startLastSeenAlertsBump(userId: string): { previousCutoff: Promise<string | null>; saved: Promise<void> } {
  const previousCutoff = getUserSettings(userId).then((settings) => settings.last_seen_alerts_at);
  const saved = previousCutoff.then(() => patchUserSettings(userId, { last_seen_alerts_at: new Date().toISOString() }));
  return { previousCutoff, saved };
}
