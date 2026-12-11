"use client";

import { useLinkStatus } from "next/link";

/**
 * Put inside a <Link>. Nav links don't prefetch (see NavLink.tsx), so a
 * tap can take a moment before the next page arrives: while it does, a
 * thin gold bar runs along the top of the screen so the tap always feels
 * answered. Always rendered and only faded in, so nothing shifts.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`mj-nav-progress${pending ? " is-pending" : ""}`} />;
}
