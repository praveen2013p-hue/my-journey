"use client";

import { useState } from "react";
import type { Market } from "@/lib/db/schema-types";
import { OrderWindow } from "./OrderWindow";

/** The "+ Add trade" / "+ Log sell" buttons; both open the broker-style order window. */
export function AddExecutionModal({
  market,
  strategyTagNames,
  initialSide = "buy",
  buttonLabel = "+ Add trade",
  symbolOptions,
  holdings,
  providerSymbols,
}: {
  market: Market;
  strategyTagNames: string[];
  /** Opens the form pre-set to this side - e.g. a "+ Log sell" button next to the Trades table. */
  initialSide?: "buy" | "sell";
  buttonLabel?: string;
  /** When given, the symbol field offers these as a datalist (e.g. currently-held symbols for a sell-only entry point) instead of free text only. */
  symbolOptions?: string[];
  /** Qty held per stock, so a sell shows "You hold N". */
  holdings?: Record<string, number>;
  /** App symbol -> Yahoo ticker for the live price at the top of the window. */
  providerSymbols?: Record<string, string | null>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
      >
        {buttonLabel}
      </button>

      {open && (
        <OrderWindow
          market={market}
          initialSide={initialSide}
          strategyTagNames={strategyTagNames}
          symbolOptions={symbolOptions}
          holdings={holdings}
          providerSymbols={providerSymbols}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
