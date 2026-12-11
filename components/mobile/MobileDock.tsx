"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLabels } from "@/components/LabelsProvider";
import { labelFor } from "@/lib/custom-labels";
import { DashboardIcon, MenuIcon, NetWorthIcon, PersonalSpaceIcon, SearchIcon } from "../icons";
import { LinkPending } from "./LinkPending";

export const OPEN_SEARCH_EVENT = "mj-open-search";

/** Shorter built-in names so they fit under an icon; your own names win. */
const SHORT: Record<string, string> = { personal_space: "Personal" };

const LINKS = [
  { href: "/dashboard", key: "dashboard", Icon: DashboardIcon },
  { href: "/net-worth", key: "net_worth", Icon: NetWorthIcon },
] as const;
const LINKS_RIGHT = [{ href: "/personal-space", key: "personal_space", Icon: PersonalSpaceIcon }] as const;

/**
 * Phone-only bottom bar (Dec 2026 polish): the pages used most, search and
 * the full menu sit under the thumb, like a native app. It slides away
 * while you scroll down to read and comes back as soon as you scroll up.
 * Uses your own page names from Settings > Rename pages.
 */
export function MobileDock({
  pathname,
  onOpenMenu,
  menuOpen,
}: {
  pathname: string;
  onOpenMenu: () => void;
  menuOpen: boolean;
}) {
  const labels = useLabels();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;
    function onScroll() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY;
        if (Math.abs(delta) < 6) return;
        setHidden(delta > 0 && y > 120);
        lastY = y;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const item = ({ href, key, Icon }: { href: string; key: string; Icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        prefetch={false}
        aria-current={active ? "page" : undefined}
        className={`mj-dock-item${active ? " is-active" : ""}`}
      >
        <LinkPending />
        <Icon width={20} height={20} />
        <span className="mj-dock-label">{labels[key] ?? SHORT[key] ?? labelFor(labels, key)}</span>
      </Link>
    );
  };

  return (
    <nav aria-label="Quick" className={`mj-dock grid md:hidden${hidden || menuOpen ? " is-hidden" : ""}`}>
      {LINKS.map(item)}
      <button
        type="button"
        className="mj-dock-item mj-dock-search"
        aria-label="Search everything"
        onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
      >
        <span className="mj-dock-search-orb">
          <SearchIcon width={20} height={20} />
        </span>
      </button>
      {LINKS_RIGHT.map(item)}
      <button type="button" className="mj-dock-item" aria-label="Open menu" onClick={onOpenMenu}>
        <MenuIcon width={20} height={20} />
        <span className="mj-dock-label">Menu</span>
      </button>
    </nav>
  );
}
