"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { goldBtn } from "./SettingCard";

/** Settings -> Alert health: re-run alerts that failed processing (BRIEF.md §17.1 "Replay"). */
export function ReplayAlertsButton({ count }: { count: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function replay() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/alerts-replay", { method: "POST" });
      const data = (await res.json()) as { tried?: number; fixed?: number; error?: string };
      if (!res.ok) throw new Error(data.error ?? "failed");
      toast(`Saved ${data.fixed} of ${data.tried} alerts`, data.fixed === data.tried ? "success" : "error");
      router.refresh();
    } catch {
      toast("Replay failed - try again in a minute", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={replay} disabled={busy} className={`${goldBtn} mt-2.5`}>
      {busy ? "Replaying…" : `Replay ${count} failed alert${count === 1 ? "" : "s"}`}
    </button>
  );
}
