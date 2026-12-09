"use client";

import Link from "next/link";

/** One plain nav row - shared by every standalone item and every item inside a section, so the active-highlight/prefetch/collapsed logic lives in exactly one place. */
export function NavLink({
  item,
  collapsed,
  pathname,
  onNavigate,
}: {
  item: { href: string; label: string; Icon: React.ComponentType<React.SVGProps<SVGSVGElement>> };
  collapsed: boolean;
  pathname: string;
  onNavigate: () => void;
}) {
  const { href, label, Icon } = item;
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
      className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-all duration-200 [&>svg]:transition-transform [&>svg]:duration-200 hover:[&>svg]:scale-110 ${
        collapsed ? "justify-center px-2.5" : ""
      } ${
        isActive
          ? "bg-gold-wash-strong text-gold-light shadow-sm ring-1 ring-inset ring-gold-border/60"
          : "text-muted hover:bg-panel-alt hover:text-text hover:ring-1 hover:ring-inset hover:ring-border-strong"
      }`}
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
      <Icon />
      {!collapsed && <span>{label}</span>}
    </Link>
  );
}
