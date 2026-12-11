"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMarketRegimes } from "@/lib/use-regime";
import type { NavLayout } from "@/lib/db/schema-types";
import { MobileDock } from "./mobile/MobileDock";
import { PrivacyToggle } from "./PrivacyToggle";
import { CommandPalette } from "./search/CommandPalette";
import { NavLayoutEditor } from "./sidebar/NavLayoutEditor";
import { NavLink } from "./sidebar/NavLink";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DashboardIcon,
  SettingsIcon,
  ThemeIcon,
} from "./icons";

// Standalone "anchor" items that sit outside every section (direct ask,
// when the drag-and-drop layout was scoped: "keep Dashboard/Settings
// fixed... everything else freely draggable") - a single landing page at
// the top, a single admin page at the bottom, never moved by the layout
// editor below.
const DASHBOARD_ITEM = { href: "/dashboard", label: "Dashboard", labelKey: "dashboard", Icon: DashboardIcon };
const SETTINGS_ITEM = { href: "/settings", label: "Settings", labelKey: "settings", Icon: SettingsIcon };

const COLLAPSE_STORAGE_KEY = "mj.sidebar.collapsed";

type Stage = 1 | 2 | 3 | 4 | null;

interface SidebarProps {
  siteName: string;
  email: string;
  navLayout: NavLayout;
}

/** BRIEF.md §8: green = Stage 2, yellow = Stage 1, red = Stage 3 or 4. */
function regimeDotClass(stage: Stage): string {
  if (stage === 2) return "bg-pos";
  if (stage === 1) return "bg-stage1";
  if (stage === 3 || stage === 4) return "bg-neg";
  return "bg-border-strong";
}

function regimeLabel(stage: Stage): string {
  return stage === null ? "—" : `Stage ${stage}`;
}

export function Sidebar({ siteName, email, navLayout }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { india, us } = useMarketRegimes();
  const regime = { india: india.stage, us: us.stage };

  useEffect(() => {
    // One-time sync from localStorage (a client-only external system) on
    // mount - can't be a lazy useState initializer without a server/client
    // hydration mismatch, since this value doesn't exist during SSR.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === "1");
    } catch {
      // localStorage unavailable (private window etc.) - default to expanded.
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  const onNavigate = () => setMobileOpen(false);

  // Phone drawer: Escape closes it, the page behind can't scroll, and it
  // can be swiped away to the left like a native app drawer.
  const drawerRef = useRef<HTMLElement>(null);
  const swipe = useRef<{ x: number; y: number; dx: number } | null>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  function onDrawerTouchStart(e: React.TouchEvent) {
    swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 };
  }
  function onDrawerTouchMove(e: React.TouchEvent) {
    const s = swipe.current;
    const el = drawerRef.current;
    if (!s || !el) return;
    const dx = e.touches[0].clientX - s.x;
    if (s.dx === 0 && Math.abs(e.touches[0].clientY - s.y) > Math.abs(dx)) {
      swipe.current = null; // a scroll, not a swipe
      return;
    }
    s.dx = Math.min(0, dx);
    // The open animation's fill would otherwise override the inline transform.
    el.style.animation = "none";
    el.style.transition = "none";
    el.style.transform = `translateX(${s.dx}px)`;
  }
  function onDrawerTouchEnd() {
    const s = swipe.current;
    const el = drawerRef.current;
    swipe.current = null;
    if (!el) return;
    el.style.transition = "transform 0.25s var(--mj-ease-out)";
    if (s && s.dx < -70) {
      el.style.transform = "translateX(-100%)";
      window.setTimeout(() => setMobileOpen(false), 200);
    } else {
      el.style.transform = "";
    }
  }

  const nav = (
    <>
      <div className={`flex items-center gap-2.5 px-1 ${collapsed ? "flex-col" : "justify-between"}`}>
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="mj-brand-mark grid h-10 w-10 shrink-0 place-items-center rounded-xl font-serif text-lg font-semibold" aria-hidden="true">
            {siteName.trim().charAt(0).toUpperCase() || "M"}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate font-serif text-[22px] font-semibold leading-tight text-gold-light">{siteName}</span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.22em] text-muted">Private workspace</span>
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={toggleCollapsed}
          className="hidden md:flex items-center justify-center rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
        </button>
      </div>

      <CommandPalette collapsed={collapsed} global={!mobileOpen} />

      <div
        className={`mj-regime-card flex flex-col gap-1.5 rounded-xl border p-2.5 text-xs text-muted ${collapsed ? "items-center px-1" : ""}`}
        aria-label="Market regime"
      >
        {collapsed ? (
          <div className="flex items-center gap-1.5 py-1">
            <span className={`inline-block h-[9px] w-[9px] rounded-full ${regimeDotClass(regime.india)}`} />
            <span className={`inline-block h-[9px] w-[9px] rounded-full ${regimeDotClass(regime.us)}`} />
          </div>
        ) : (
          <>
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted/80">Market regime</div>
            <div className="flex items-center justify-between gap-2">
              <span>🇮🇳 India</span>
              <span className="flex items-center gap-2 text-text">
                <span className={`${regime.india === 2 ? "mj-live-dot " : ""}inline-block h-[9px] w-[9px] rounded-full ${regimeDotClass(regime.india)}`} />
                {regimeLabel(regime.india)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>🇺🇸 US</span>
              <span className="flex items-center gap-2 text-text">
                <span className={`${regime.us === 2 ? "mj-live-dot " : ""}inline-block h-[9px] w-[9px] rounded-full ${regimeDotClass(regime.us)}`} />
                {regimeLabel(regime.us)}
              </span>
            </div>
          </>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-0.5" aria-label="Main">
        <NavLink item={DASHBOARD_ITEM} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />

        <NavLayoutEditor
          initialLayout={navLayout}
          collapsed={collapsed}
          pathname={pathname}
          onNavigate={onNavigate}
        />

        <div className="mj-nav-rule my-2 h-px" />
        <NavLink item={SETTINGS_ITEM} collapsed={collapsed} pathname={pathname} onNavigate={onNavigate} />
      </nav>

      <div className={`mj-profile-card flex flex-col gap-2 rounded-xl border p-2.5 text-sm text-muted ${collapsed ? "items-center px-1" : ""}`}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="mj-avatar inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full font-semibold">
            {email.charAt(0).toUpperCase()}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[13px] text-text">{email.split("@")[0]}</span>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-gold-light/80">Signed in</span>
            </span>
          )}
        </div>
        <div className={`flex items-center gap-2 ${collapsed ? "flex-col" : ""}`}>
          <PrivacyToggle className={collapsed ? "mt-1" : "ml-auto"} />
          <ThemeToggleButton compact={collapsed} />
          <SignOutButton compact={collapsed} />
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile top bar - stays pinned, frosted glass over the page */}
      <div
        className="mj-topbar sticky top-0 z-30 flex items-center justify-between border-b border-border px-4 py-3 md:hidden"
        style={{ viewTransitionName: "mj-topbar" }}
      >
        <span className="font-serif text-xl font-semibold text-gold">{siteName}</span>
        {/* The menu button lives in the bottom dock now (MobileDock). */}
        <span className="ml-auto">
          <PrivacyToggle />
        </span>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close menu"
            className="mj-backdrop absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            ref={drawerRef}
            onTouchStart={onDrawerTouchStart}
            onTouchMove={onDrawerTouchMove}
            onTouchEnd={onDrawerTouchEnd}
            onTouchCancel={onDrawerTouchEnd}
            className="mj-drawer mj-sidebar relative z-50 flex h-full w-[min(84vw,300px)] flex-col gap-5 overflow-y-auto overscroll-contain bg-sidebar p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]"
          >
            {nav}
          </aside>
        </div>
      )}

      <MobileDock pathname={pathname} menuOpen={mobileOpen} onOpenMenu={() => setMobileOpen(true)} />

      <aside
        style={{ viewTransitionName: "mj-sidebar" }}
        className={`mj-sidebar hidden md:sticky md:top-0 md:flex md:h-screen md:flex-col md:gap-5 self-start overflow-y-auto border-r border-border bg-sidebar p-4 transition-[flex-basis] ${
          collapsed ? "md:basis-[72px] md:px-2.5" : "md:basis-[248px]"
        } flex-shrink-0`}
      >
        {nav}
      </aside>
    </>
  );
}

function ThemeToggleButton({ compact }: { compact: boolean }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    // One-time sync from the <html data-theme> the root layout already set
    // server-side - can't be a lazy initializer without a hydration mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme((document.documentElement.getAttribute("data-theme") as "dark" | "light") ?? "dark");
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      document.cookie = `mj_theme=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // ignore
    }
    fetch("/api/settings/theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => {
      // best-effort; the cookie + DOM update already give instant feedback
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch theme"
      className={`flex min-h-[40px] items-center justify-center rounded-md border border-border-strong bg-panel-alt px-2.5 text-muted hover:bg-panel ${compact ? "mt-1" : ""}`}
    >
      <ThemeIcon />
    </button>
  );
}

function SignOutButton({ compact }: { compact?: boolean }) {
  return (
    <form action="/api/auth/sign-out" method="POST" className={compact ? "mt-1" : ""}>
      <button
        type="submit"
        className="min-h-[40px] rounded-md border border-border-strong bg-panel-alt px-2.5 text-xs font-medium text-muted hover:bg-panel hover:text-text"
      >
        Sign out
      </button>
    </form>
  );
}
