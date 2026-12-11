"use client";

import type { ReactNode } from "react";
import { goToNwTab, type NwTabId } from "./NwTabs";

/** A card or link that opens another Net Worth tab. */
export function TabLink({ tab, className, children, label }: { tab: NwTabId; className?: string; children: ReactNode; label?: string }) {
  return (
    <button type="button" onClick={() => goToNwTab(tab)} className={className} aria-label={label}>
      {children}
    </button>
  );
}
