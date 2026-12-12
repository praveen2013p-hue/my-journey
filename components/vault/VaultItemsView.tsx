"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import type { VaultDocumentRow, VaultItemCategory, VaultItemRow } from "@/lib/db/schema-types";
import { FREQUENCY_OPTIONS, VAULT_CATEGORY_META, formatDueDate, frequencyLabel, subKindLabel } from "./category-meta";
import { RevealIdentifier } from "./RevealIdentifier";
import { VaultDocuments } from "./VaultDocuments";
import { undoableDelete } from "@/lib/toast";

interface FormValues {
  owner_label: string;
  title: string;
  institution: string;
  sub_kind: string;
  identifier: string;
  amount_primary: string;
  amount_secondary: string;
  frequency: string;
  due_date: string;
  nominee: string;
  notes: string;
}

function emptyForm(item?: VaultItemRow): FormValues {
  return {
    owner_label: item?.owner_label ?? "Self",
    title: item?.title ?? "",
    institution: item?.institution ?? "",
    sub_kind: item?.sub_kind ?? "",
    identifier: "",
    amount_primary: item?.amount_primary != null ? String(item.amount_primary) : "",
    amount_secondary: item?.amount_secondary != null ? String(item.amount_secondary) : "",
    frequency: item?.frequency ?? "",
    due_date: item?.due_date ?? "",
    nominee: item?.nominee ?? "",
    notes: item?.notes ?? "",
  };
}

function toPayload(values: FormValues, includeIdentifier: boolean) {
  return {
    owner_label: values.owner_label.trim() || "Self",
    title: values.title.trim(),
    institution: values.institution.trim(),
    sub_kind: values.sub_kind || null,
    ...(includeIdentifier ? { identifier: values.identifier.trim() || null } : {}),
    amount_primary: values.amount_primary ? Number(values.amount_primary) : null,
    amount_secondary: values.amount_secondary ? Number(values.amount_secondary) : null,
    frequency: values.frequency || null,
    due_date: values.due_date || null,
    nominee: values.nominee.trim() || null,
    notes: values.notes.trim() || null,
  };
}

/** The category-specific fields - shared by the add and edit forms. `identifierPlaceholder` hints that leaving it blank on edit keeps the stored value unchanged. */
function ItemFields({
  category,
  values,
  onChange,
  identifierPlaceholder,
}: {
  category: VaultItemCategory;
  values: FormValues;
  onChange: (next: FormValues) => void;
  identifierPlaceholder?: string;
}) {
  const meta = VAULT_CATEGORY_META[category];

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    onChange({ ...values, [key]: value });
  }

  return (
    <div className="flex flex-wrap items-end gap-2.5">
      <label className="text-xs text-muted">
        Title
        <input
          type="text"
          required
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="e.g. LIC Jeevan Anand"
          className="mt-1 block min-h-[40px] w-52 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Institution
        <input
          type="text"
          required
          value={values.institution}
          onChange={(e) => set("institution", e.target.value)}
          placeholder="e.g. LIC, HDFC Bank"
          className="mt-1 block min-h-[40px] w-44 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Type
        <select
          value={values.sub_kind}
          onChange={(e) => set("sub_kind", e.target.value)}
          className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
        >
          <option value="">—</option>
          {meta.subKindOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-muted">
        Whose
        <input
          type="text"
          value={values.owner_label}
          onChange={(e) => set("owner_label", e.target.value)}
          placeholder="Self"
          className="mt-1 block min-h-[40px] w-24 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        {meta.identifierLabel}
        <input
          type="text"
          value={values.identifier}
          onChange={(e) => set("identifier", e.target.value)}
          placeholder={identifierPlaceholder ?? "Stored encrypted"}
          className="mt-1 block min-h-[40px] w-44 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        {meta.amountPrimaryLabel}
        <input
          type="number"
          min="0"
          step="0.01"
          value={values.amount_primary}
          onChange={(e) => set("amount_primary", e.target.value)}
          placeholder="0"
          className="mt-1 block min-h-[40px] w-32 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      {meta.amountSecondaryLabel && (
        <label className="text-xs text-muted">
          {meta.amountSecondaryLabel}
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.amount_secondary}
            onChange={(e) => set("amount_secondary", e.target.value)}
            placeholder="0"
            className="mt-1 block min-h-[40px] w-28 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
          />
        </label>
      )}
      {meta.showFrequency && (
        <label className="text-xs text-muted">
          Frequency
          <select
            value={values.frequency}
            onChange={(e) => set("frequency", e.target.value)}
            className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
          >
            <option value="">—</option>
            {FREQUENCY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="text-xs text-muted">
        {meta.dueDateLabel}
        <input
          type="date"
          value={values.due_date}
          onChange={(e) => set("due_date", e.target.value)}
          className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Nominee
        <input
          type="text"
          value={values.nominee}
          onChange={(e) => set("nominee", e.target.value)}
          placeholder="Optional"
          className="mt-1 block min-h-[40px] w-36 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="w-full text-xs text-muted">
        Notes
        <textarea
          rows={2}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Where to find the physical copy, who to call, anything your family should know…"
          className="mt-1 block w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-sm text-text"
        />
      </label>
    </div>
  );
}

function AddItemForm({ category, onDone }: { category: VaultItemCategory; onDone: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<FormValues>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.title.trim() || !values.institution.trim()) {
      setError("Title and institution are required.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/vault/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, ...toPayload(values, true) }),
      });
      if (!res.ok) throw new Error("Couldn't save.");
      setValues(emptyForm());
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 rounded-xl border border-border bg-panel p-4">
      <ItemFields category={category} values={values} onChange={setValues} />
      <div className="flex items-center gap-2.5">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
        {error && <span className="text-xs text-neg">{error}</span>}
      </div>
    </form>
  );
}

function EditItemForm({ item, onDone }: { item: VaultItemRow; onDone: () => void }) {
  const [values, setValues] = useState<FormValues>(emptyForm(item));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.title.trim() || !values.institution.trim()) {
      setError("Title and institution are required.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // Blank identifier on edit means "leave it unchanged" - only send it
      // when the person actually typed a replacement value.
      const res = await fetch(`/api/vault/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(values, values.identifier.trim().length > 0)),
      });
      if (!res.ok) throw new Error("Couldn't save changes.");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 rounded-xl border border-border-strong bg-panel-alt p-4">
      <ItemFields
        category={item.category}
        values={values}
        onChange={setValues}
        identifierPlaceholder="Leave blank to keep the saved number"
      />
      <div className="flex items-center gap-2.5">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[36px] rounded-md border border-gold bg-gold px-3 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
          Cancel
        </button>
        {error && <span className="text-xs text-neg">{error}</span>}
      </div>
    </form>
  );
}

function formatAmount(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

const ICONS: Record<string, string> = {
  "insurance:life": "🛡️",
  "insurance:health": "🩺",
  "insurance:vehicle": "🚗",
  "insurance:home": "🏠",
  "bank_account:fixed_deposit": "🏦",
  "bank_account:recurring_deposit": "🔁",
  "loan:home": "🏡",
  "loan:vehicle": "🚙",
  "loan:credit_card": "💳",
};
const CATEGORY_ICON: Record<VaultItemCategory, string> = { insurance: "🛡️", bank_account: "🏛️", loan: "📄" };

function iconFor(category: VaultItemCategory, subKind: string | null): string {
  return ICONS[`${category}:${subKind}`] ?? CATEGORY_ICON[category];
}

function daysFromToday(dueIso: string, todayIso: string): number {
  return Math.round((Date.parse(`${dueIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
}

function ItemRow({ item, documents }: { item: VaultItemRow; documents: VaultDocumentRow[] }) {
  const router = useRouter();
  // IST "today", read once - due badges only need day precision.
  const [today] = useState(() => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10));
  const [editing, setEditing] = useState(false);
  const meta = VAULT_CATEGORY_META[item.category];

  async function handleDelete() {
    if (!(await undoableDelete("Deleting this record and its documents"))) return;
    await fetch(`/api/vault/items/${item.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (editing) {
    return (
      <div className="col-span-full">
        <EditItemForm
          item={item}
          onDone={() => {
            setEditing(false);
            router.refresh();
          }}
        />
      </div>
    );
  }

  const headline =
    item.amount_primary != null ? { label: meta.amountPrimaryLabel, value: formatAmount(item.amount_primary) } : null;
  const days = item.due_date ? daysFromToday(item.due_date, today) : null;
  const needsNominee = item.category !== "loan" && !item.nominee?.trim();

  return (
    <div className={`mj-vault-card mj-vault-${item.category} mj-fade-in group relative flex flex-col overflow-hidden rounded-2xl border`}>
      <div className="mj-vault-band flex items-start justify-between gap-3 px-4 pb-3 pt-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mj-vault-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg" aria-hidden="true">
            {iconFor(item.category, item.sub_kind)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-serif text-[17px] font-semibold leading-snug text-text">{item.title}</p>
            <p className="truncate text-xs text-muted">
              {item.institution}
              {subKindLabel(item.category, item.sub_kind) ? ` · ${subKindLabel(item.category, item.sub_kind)}` : ""} ·{" "}
              {item.owner_label}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-1 opacity-70 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
          >
            Delete
          </button>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        {headline && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{headline.label}</div>
            <div className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight">{headline.value}</div>
          </div>
        )}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          {item.amount_secondary != null && meta.amountSecondaryLabel && (
            <div>
              <dt className="text-muted">{meta.amountSecondaryLabel}</dt>
              <dd className="font-medium tabular-nums">
                {formatAmount(item.amount_secondary)}
                {frequencyLabel(item.frequency) && <span className="text-muted"> / {frequencyLabel(item.frequency)?.toLowerCase()}</span>}
              </dd>
            </div>
          )}
          {item.due_date && (
            <div>
              <dt className="text-muted">{meta.dueDateLabel}</dt>
              <dd className="font-medium">{formatDueDate(item.due_date)}</dd>
            </div>
          )}
          <div>
            <dt className="text-muted">Nominee</dt>
            <dd className={`font-medium ${needsNominee ? "text-gold-light" : ""}`}>{item.nominee || (item.category === "loan" ? "—" : "Not named yet")}</dd>
          </div>
          <div>
            <dt className="text-muted">{meta.identifierLabel}</dt>
            <dd className="font-medium">
              <RevealIdentifier itemId={item.id} hasIdentifier={Boolean(item.identifier_enc)} />
            </dd>
          </div>
        </dl>
        {days != null && days >= 0 && days <= 60 && (
          <span
            className={`w-fit rounded-full border px-2.5 py-1 text-[11px] font-medium ${days <= 7 ? "border-neg-border bg-neg-wash text-neg" : "border-gold-border bg-gold-wash text-gold-light"}`}
          >
            ⏰ {days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`}
          </span>
        )}
        {item.notes && <p className="whitespace-pre-wrap text-sm text-muted">{item.notes}</p>}
        <div className="mt-auto">
          <VaultDocuments vaultItemId={item.id} documents={documents} />
        </div>
      </div>
    </div>
  );
}

export function VaultItemsView({
  category,
  items,
  documentsByItemId,
}: {
  category: VaultItemCategory;
  items: VaultItemRow[];
  documentsByItemId: Record<string, VaultDocumentRow[]>;
}) {
  const [adding, setAdding] = useState(false);
  const meta = VAULT_CATEGORY_META[category];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-xl font-semibold">{meta.label}</h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="flex min-h-[40px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
        >
          + Add
        </button>
      </div>

      {adding && <AddItemForm category={category} onDone={() => setAdding(false)} />}

      {items.length === 0 && !adding ? (
        <EmptyState>Nothing here yet. Add your first {meta.label.toLowerCase()} record above.</EmptyState>
      ) : (
        items.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ItemRow key={item.id} item={item} documents={documentsByItemId[item.id] ?? []} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
