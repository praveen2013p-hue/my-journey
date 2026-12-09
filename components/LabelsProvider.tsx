"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LABELS, labelFor, TITLE_TO_KEY, type CustomLabels } from "@/lib/custom-labels";

const LabelsContext = createContext<CustomLabels>({});

/** Makes your private page names available to the sidebar and every page heading. */
export function LabelsProvider({ labels, children }: { labels: CustomLabels; children: ReactNode }) {
  return <LabelsContext.Provider value={labels}>{children}</LabelsContext.Provider>;
}

export function useLabels(): CustomLabels {
  return useContext(LabelsContext);
}

/** Your name for a page, by key. */
export function useLabel(key: string): string {
  return labelFor(useContext(LabelsContext), key);
}

/** Renders a built-in page title as your own name for it, if you've renamed it. */
export function PageTitleText({ title }: { title: string }) {
  const labels = useContext(LabelsContext);
  const key = TITLE_TO_KEY[title];
  return <>{key && key in DEFAULT_LABELS ? labelFor(labels, key) : title}</>;
}
