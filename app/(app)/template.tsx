import { ViewTransition } from "react";

/**
 * Templates remount on every navigation (unlike the layout), so this is
 * where page-to-page transitions live: the old page fades out, the new one
 * fades and rises in. The sidebar sits in the layout with its own
 * view-transition name, so it stays perfectly still. See app/globals.css.
 */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="mj-page" exit="mj-page" default="none">
      {children}
    </ViewTransition>
  );
}
