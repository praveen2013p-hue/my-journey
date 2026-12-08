import { renderAppIcon } from "@/lib/app-icon";

/** Plain route handler, not the `icon` file convention, so the manifest (app/manifest.ts) can reference a stable path instead of Next's cache-busted `/icon?<hash>` URL. */
export function GET() {
  return renderAppIcon(192);
}
