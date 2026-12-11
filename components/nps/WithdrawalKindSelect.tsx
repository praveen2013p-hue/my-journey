"use client";

import type { NpsWithdrawalKind } from "@/lib/db/schema-types";
import { WITHDRAWAL_KIND_LABEL } from "@/lib/nps-withdrawal";

const KINDS = Object.keys(WITHDRAWAL_KIND_LABEL) as NpsWithdrawalKind[];

export function isWithdrawalKind(v: string): v is NpsWithdrawalKind {
  return (KINDS as string[]).includes(v);
}

/**
 * What to send for withdrawal_kind (migration 0035). Left out entirely
 * when there is nothing to say - no withdrawal and no kind before - so a
 * plain contribution save never touches the new column.
 */
export function kindPayload(
  withdrawal: number,
  kind: string,
  previous: NpsWithdrawalKind | null,
): { withdrawal_kind?: NpsWithdrawalKind | null } {
  if (withdrawal > 0) return { withdrawal_kind: isWithdrawalKind(kind) ? kind : null };
  if (previous) return { withdrawal_kind: null };
  return {};
}

/** "What kind of withdrawal was it?" - drives the partial-withdrawal limit and count. */
export function WithdrawalKindSelect({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (v: string) => void;
  compact?: boolean;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Withdrawal type"
      className={`rounded-md border border-border-strong bg-field px-2 text-sm text-text ${compact ? "min-h-[36px] w-44" : "min-h-[40px] w-full"}`}
    >
      <option value="">Withdrawal type (if any)</option>
      {KINDS.map((k) => (
        <option key={k} value={k}>
          {WITHDRAWAL_KIND_LABEL[k]}
        </option>
      ))}
    </select>
  );
}
