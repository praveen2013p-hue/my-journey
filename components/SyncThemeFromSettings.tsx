"use client";

import { useEffect } from "react";
import type { LookId } from "@/lib/looks";
import { stampLook } from "@/lib/theme-client";

/**
 * Reconciles <html data-theme / data-look> with the signed-in user's saved
 * look (lib/db/settings.ts) - e.g. after signing in on a new device where the
 * cookies don't match the DB yet. A plain effect, not a raw `<script>` tag:
 * Next 16's dev overlay flags inline scripts inside React components, and a
 * client component also re-runs this on client-side navigation.
 */
export function SyncThemeFromSettings({ look }: { look: LookId }) {
  useEffect(() => {
    try {
      stampLook(look);
    } catch {
      // ignore - worst case the root layout's cookie-based guess stands.
    }
  }, [look]);

  return null;
}
