"use client";

import Link from "next/link";
import { useLabels } from "@/components/LabelsProvider";
import { LinkPending } from "@/components/mobile/LinkPending";
import { labelFor } from "@/lib/custom-labels";

/** One plain nav row - shared by every standalone item and every item inside a section, so the active-highlight/prefetch/collapsed logic lives in exactly one place. */
export function NavLink({
  item,
  collapsed,
  pathname,
  onNavigate,
}: {
  /** labelKey: the page's key in lib/custom-labels.ts, so your private name for it shows here. */
  item: { href: string; label: string; labelKey?: string; Icon: React.ComponentType<React.SVGProps<SVGSVGElement>> };
  collapsed: boolean;
  pathname: string;
  onNavigate: () => void;
}) {
  const labels = useLabels();
  const { href, Icon } = item;
  const label = item.labelKey ? labelFor(labels, item.labelKey) : item.label;
  const isActive = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      // Every one of these is always on screen on every page (BRIEF.md
      // layout), so Next's default viewport prefetch was silently
      // re-rendering and re-fetching every other tab's server data in
      // the background on every single page view - including live
      // Yahoo/Kite calls - well before the user ever clicked it
      // (DECISIONS.md). Off by default; a real click still navigates
      // immediately, it just isn't pre-warmed.
      prefetch={false}
      className={`mj-nav-link group relative flex min-h-[42px] items-center gap-3 rounded-xl px-2 py-1.5 text-[14px] font-medium transition-all duration-200 ${
        collapsed ? "justify-center px-1.5" : ""
      } ${isActive ? "mj-nav-active text-gold-light" : "text-muted hover:text-text"}`}
      onClick={onNavigate}
    >
      {isActive && !collapsed && (
        <span
          // Named, so the gold marker glides from the old tab to the new
          // one during the page transition (app/globals.css).
          style={{ viewTransitionName: "mj-nav-marker" }}
          className="absolute left-0.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gold"
        />
      )}
      <LinkPending />
      <span className="mj-nav-icon grid h-8 w-8 shrink-0 place-items-center rounded-lg">
        <Icon width={17} height={17} />
      </span>
      {!collapsed && <span className="min-w-0 leading-tight">{label}</span>}
    </Link>
  );
}
