import { renderAppIcon } from "@/lib/app-icon";

/** Plain route handler, not the `icon` file convention, so the manifest (app/manifest.ts) can reference a stable path instead of Next's cache-busted `/icon?<hash>` URL. Padded for Android's maskable-icon safe zone. */
export function GET() {
  return renderAppIcon(512, true);
}
