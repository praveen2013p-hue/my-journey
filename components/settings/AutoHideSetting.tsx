"use client";

import { useEffect, useState } from "react";
import { IDLE_CHOICES, IDLE_DEFAULT, readIdleMinutes, writeIdleMinutes } from "@/lib/idle-privacy";
import { toast } from "@/lib/toast";

/** Settings > Security: how long before amounts hide by themselves (this device). */
export function AutoHideSetting() {
  const [min, setMin] = useState<number>(IDLE_DEFAULT);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMin(readIdleMinutes());
  }, []);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="mj-idle-min" className="text-sm text-muted">
        Hide money amounts after this long without a touch, or when you come back to the app after that long:
      </label>
      <select
        id="mj-idle-min"
        value={min}
        onChange={(e) => {
          const v = Number(e.target.value);
          setMin(v);
          writeIdleMinutes(v);
          toast(v === 0 ? "Auto-hide is off on this device" : `Amounts will hide after ${v} quiet minutes`);
        }}
        className="min-h-[44px] max-w-xs rounded-lg border border-border-strong bg-field px-3 text-base text-text sm:text-sm"
      >
        {IDLE_CHOICES.map((c) => (
          <option key={c} value={c}>
            {c === 0 ? "Never" : `${c} minutes`}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted">Saved on this device only. Percentages stay visible.</p>
    </div>
  );
}
