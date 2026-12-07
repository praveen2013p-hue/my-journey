"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { MutualFundProfileRow } from "@/lib/db/schema-types";
import { ChevronRightIcon, MutualFundIcon } from "@/components/icons";

/**
 * "Mutual Funds" as an expandable tree (DECISIONS.md): one login can
 * track more than one family member's portfolio ("Self", plus whatever
 * else the user names - fully open, no preset set). Clicking the parent
 * row toggles expand/collapse rather than navigating; each profile
 * underneath is a real link to `/mutual-funds?profile=<id>`.
 */
export function MutualFundsTreeNav({
  profiles: initialProfiles,
  collapsed,
}: {
  profiles: MutualFundProfileRow[];
  collapsed: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const isOnMutualFunds = pathname === "/mutual-funds" || pathname.startsWith("/mutual-funds/");
  const activeProfileId = searchParams.get("profile");

  // Own copy, updated optimistically the moment a profile is created -
  // doesn't wait on (or race with) the server layout re-fetching its own
  // `profiles` prop, which App Router navigation isn't guaranteed to do
  // for a shared layout on a same-route, search-param-only navigation.
  const [profiles, setProfiles] = useState(initialProfiles);
  const [syncedInitialProfiles, setSyncedInitialProfiles] = useState(initialProfiles);

  // A router.refresh() anywhere else in the app (adding a trade, editing
  // strategy tags, ...) makes the server layout re-fetch a
  // fresh `initialProfiles` array. This component isn't remounted by that
  // (it's not a navigation), so without this the local state above would
  // never pick up the new array - keep it in sync, on top of the optimistic
  // local add on submit. Adjusted during render (React's documented pattern
  // for this), not in an effect.
  if (initialProfiles !== syncedInitialProfiles) {
    setSyncedInitialProfiles(initialProfiles);
    setProfiles(initialProfiles);
  }

  const [userToggledExpanded, setUserToggledExpanded] = useState<boolean | null>(null);
  const expanded = userToggledExpanded ?? isOnMutualFunds;

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleAddProfile(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/mutual-fund-profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (res.ok) {
        const { profile } = await res.json();
        setNewName("");
        setAdding(false);
        setProfiles((prev) => [...prev, profile]);
        router.push(`/mutual-funds?profile=${profile.id}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (collapsed) {
    return (
      <Link
        href="/mutual-funds"
        prefetch={false}
        className={`flex min-h-[44px] items-center justify-center rounded-xl px-2.5 font-medium transition-all duration-200 ${
          isOnMutualFunds
            ? "bg-gold-wash-strong text-gold-light shadow-sm ring-1 ring-inset ring-gold-border/60"
            : "text-muted hover:bg-panel-alt hover:text-text hover:ring-1 hover:ring-inset hover:ring-border-strong"
        }`}
      >
        <MutualFundIcon />
      </Link>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setUserToggledExpanded(!expanded)}
        className={`relative flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-all duration-200 ${
          isOnMutualFunds && !activeProfileId
            ? "bg-gold-wash-strong text-gold-light shadow-sm ring-1 ring-inset ring-gold-border/60"
            : "text-muted hover:bg-panel-alt hover:text-text hover:ring-1 hover:ring-inset hover:ring-border-strong"
        }`}
      >
        {isOnMutualFunds && !activeProfileId && (
          <span className="absolute left-0.5 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gold" />
        )}
        <MutualFundIcon />
        <span className="flex-1 text-left">Mutual Funds</span>
        <ChevronRightIcon className={`transition-transform ${expanded ? "rotate-90" : ""}`} />
      </button>

      {expanded && (
        <div className="ml-4 mt-1 flex flex-col gap-1 border-l border-border pl-3">
          {profiles.map((profile) => {
            const isActive = isOnMutualFunds && activeProfileId === profile.id;
            return (
              <Link
                key={profile.id}
                href={`/mutual-funds?profile=${profile.id}`}
                prefetch={false}
                className={`flex min-h-[36px] items-center rounded-lg px-3 text-sm transition-all duration-200 ${
                  isActive
                    ? "bg-gold-wash-strong text-gold-light ring-1 ring-inset ring-gold-border/60"
                    : "text-muted hover:bg-panel-alt hover:text-text"
                }`}
              >
                {profile.name}
              </Link>
            );
          })}

          {adding ? (
            <form onSubmit={handleAddProfile} className="flex items-center gap-1.5 px-1 py-1">
              <input
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name"
                aria-label="New profile name"
                className="min-h-[32px] w-full min-w-0 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
                onBlur={() => {
                  if (!newName.trim()) setAdding(false);
                }}
              />
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[32px] flex-shrink-0 rounded-md border border-gold bg-gold px-2 text-xs font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
              >
                Add
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex min-h-[32px] items-center rounded-lg px-3 text-left text-sm text-muted hover:bg-panel-alt hover:text-text"
            >
              + Add
            </button>
          )}
        </div>
      )}
    </div>
  );
}
