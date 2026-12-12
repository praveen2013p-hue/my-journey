"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import type { VaultContactRow, VaultDocumentRow } from "@/lib/db/schema-types";
import { VaultDocuments } from "./VaultDocuments";
import { undoableDelete } from "@/lib/toast";

interface ContactForm {
  name: string;
  role: string;
  phone: string;
  email: string;
  notes: string;
}

function emptyContactForm(contact?: VaultContactRow): ContactForm {
  return {
    name: contact?.name ?? "",
    role: contact?.role ?? "",
    phone: contact?.phone ?? "",
    email: contact?.email ?? "",
    notes: contact?.notes ?? "",
  };
}

function contactPayload(values: ContactForm) {
  return {
    name: values.name.trim(),
    role: values.role.trim() || null,
    phone: values.phone.trim() || null,
    email: values.email.trim() || null,
    notes: values.notes.trim() || null,
  };
}

function ContactFields({ values, onChange }: { values: ContactForm; onChange: (next: ContactForm) => void }) {
  function set<K extends keyof ContactForm>(key: K, value: ContactForm[K]) {
    onChange({ ...values, [key]: value });
  }
  return (
    <div className="flex flex-wrap items-end gap-2.5">
      <label className="text-xs text-muted">
        Name
        <input
          type="text"
          required
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="e.g. Ramesh Iyer"
          className="mt-1 block min-h-[40px] w-44 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Role
        <input
          type="text"
          value={values.role}
          onChange={(e) => set("role", e.target.value)}
          placeholder="e.g. Insurance agent, CA, Bank RM"
          className="mt-1 block min-h-[40px] w-48 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Phone
        <input
          type="tel"
          value={values.phone}
          onChange={(e) => set("phone", e.target.value)}
          className="mt-1 block min-h-[40px] w-36 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Email
        <input
          type="email"
          value={values.email}
          onChange={(e) => set("email", e.target.value)}
          className="mt-1 block min-h-[40px] w-48 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
        />
      </label>
      <label className="w-full text-xs text-muted">
        Notes
        <textarea
          rows={2}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          className="mt-1 block w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-sm text-text"
        />
      </label>
    </div>
  );
}

function AddContactForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [values, setValues] = useState<ContactForm>(emptyContactForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setError("Name is required.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/vault/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contactPayload(values)),
      });
      if (!res.ok) throw new Error("Couldn't save.");
      setValues(emptyContactForm());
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
      <ContactFields values={values} onChange={setValues} />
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

function ContactRow({ contact }: { contact: VaultContactRow }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<ContactForm>(emptyContactForm(contact));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (!(await undoableDelete("Deleting this contact"))) return;
    await fetch(`/api/vault/contacts/${contact.id}`, { method: "DELETE" });
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.name.trim()) {
      setError("Name is required.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/vault/contacts/${contact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contactPayload(values)),
      });
      if (!res.ok) throw new Error("Couldn't save changes.");
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  if (editing) {
    return (
      <form onSubmit={handleSubmit} className="col-span-full flex flex-col gap-2.5 rounded-xl border border-border-strong bg-panel-alt p-4">
        <ContactFields values={values} onChange={setValues} />
        <div className="flex items-center gap-2.5">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[36px] rounded-md border border-gold bg-gold px-3 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
          >
            {submitting ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="text-xs text-muted hover:text-text">
            Cancel
          </button>
          {error && <span className="text-xs text-neg">{error}</span>}
        </div>
      </form>
    );
  }

  return (
    <div className="mj-fade-in flex flex-col gap-2.5 rounded-xl border border-border bg-panel p-4 transition-all duration-200 hover:border-border-strong hover:shadow-lg hover:shadow-black/10">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-serif text-[15px] leading-snug text-text">{contact.name}</p>
          {contact.role && <p className="text-xs text-muted">{contact.role}</p>}
        </div>
        <div className="flex shrink-0 gap-1.5">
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
      <div className="flex flex-wrap gap-x-4 text-xs text-muted">
        {contact.phone && <span>📞 {contact.phone}</span>}
        {contact.email && <span>✉️ {contact.email}</span>}
      </div>
      {contact.notes && <p className="whitespace-pre-wrap text-sm text-muted">{contact.notes}</p>}
    </div>
  );
}

export function VaultContactsAndDocsView({
  contacts,
  standaloneDocuments,
}: {
  contacts: VaultContactRow[];
  standaloneDocuments: VaultDocumentRow[];
}) {
  const [addingContact, setAddingContact] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <h2 className="font-serif text-xl font-semibold">Other documents</h2>
        <p className="text-xs text-muted">
          Not tied to a specific policy or account - a will, property papers, ID proofs.
        </p>
        <div className="rounded-xl border border-border bg-panel p-4">
          <VaultDocuments documents={standaloneDocuments} />
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold">Who to call</h2>
          <button
            type="button"
            onClick={() => setAddingContact((v) => !v)}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
          >
            + Add
          </button>
        </div>

        {addingContact && <AddContactForm onDone={() => setAddingContact(false)} />}

        {contacts.length === 0 && !addingContact ? (
          <EmptyState>No contacts yet. Add your advisor, CA, or bank RM above.</EmptyState>
        ) : (
          contacts.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {contacts.map((contact) => (
                <ContactRow key={contact.id} contact={contact} />
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
