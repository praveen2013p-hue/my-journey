"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MutualFundProfileRow } from "@/lib/db/schema-types";

/**
 * Replaces the old expand/collapse tree in the sidebar (direct ask: "I do
 * not like the tree hierarchy") - "Mutual Funds" is now a flat sidebar
 * link like every other item, and switching between profiles (Self,
 * spouse, ...) happens here instead, reusing the same underline-tab
 * pattern Breakouts/Pullbacks/Watchlist/Rules already use for "a few named
 * views of one page" - no new UI pattern invented for this.
 */
export function ProfileTabs({
  profiles,
  activeProfileId,
}: {
  profiles: MutualFundProfileRow[];
  activeProfileId: string;
}) {
  const router = useRouter();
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
        router.push(`/mutual-funds?profile=${profile.id}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 overflow-x-auto border-b border-border"
      role="tablist"
    >
      {profiles.map((profile) => (
        <Link
          key={profile.id}
          href={`/mutual-funds?profile=${profile.id}`}
          className={`flex min-h-[44px] items-center border-b-2 px-4 font-semibold ${
            profile.id === activeProfileId
              ? "border-gold text-gold-light"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          {profile.name}
        </Link>
      ))}

      {adding ? (
        <form
          onSubmit={handleAddProfile}
          className="flex items-center gap-1.5 px-2 py-1.5"
        >
          <input
            type="text"
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name"
            aria-label="New profile name"
            className="min-h-[32px] w-32 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
            onBlur={() => {
              if (!newName.trim()) setAdding(false);
            }}
          />
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[32px] flex-shrink-0 rounded-md border border-gold bg-gold px-2.5 text-xs font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
          >
            Add
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex min-h-[44px] items-center border-b-2 border-transparent px-4 font-semibold text-muted hover:text-text"
        >
          + Add
        </button>
      )}
    </div>
  );
}
