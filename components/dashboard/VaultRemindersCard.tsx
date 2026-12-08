import Link from "next/link";
import { Chip } from "@/components/Chip";
import type { VaultReminder } from "@/lib/vault/reminders";

const CATEGORY_LABEL: Record<VaultReminder["category"], string> = {
  insurance: "Premium",
  bank_account: "Maturity",
  loan: "EMI",
};

function dueChip(daysUntilDue: number) {
  if (daysUntilDue <= 7) return <Chip variant="red">{daysUntilDue === 0 ? "Today" : `${daysUntilDue}d`}</Chip>;
  if (daysUntilDue <= 15) return <Chip variant="amber">{daysUntilDue}d</Chip>;
  return <Chip variant="neutral">{daysUntilDue}d</Chip>;
}

/** Dashboard "coming up" widget - direct ask, see lib/vault/reminders.ts. Renders nothing when there's nothing due, same as this app's other optional dashboard cards. */
export function VaultRemindersCard({ reminders }: { reminders: VaultReminder[] }) {
  if (reminders.length === 0) return null;

  return (
    <section className="mj-card-hover rounded-xl border border-border bg-panel p-4.5" aria-label="Family Vault reminders">
      <div className="mb-3.5 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Coming up (Family Vault)</h2>
        <Link href="/vault" prefetch={false} className="text-xs text-gold-light hover:underline">
          Open Family Vault →
        </Link>
      </div>
      <div className="flex flex-col gap-2.5">
        {reminders.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3 text-sm">
            <div className="min-w-0">
              <span className="text-text">{r.title}</span>
              <span className="ml-2 text-xs text-muted">
                {r.institution} · {CATEGORY_LABEL[r.category]}
              </span>
            </div>
            {dueChip(r.daysUntilDue)}
          </div>
        ))}
      </div>
    </section>
  );
}
