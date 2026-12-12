"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { VaultDocumentRow } from "@/lib/db/schema-types";
import { undoableDelete } from "@/lib/toast";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Upload + list + download + delete for the documents attached to one
 * vault item (pass `vaultItemId`) or the standalone pile (omit it - a
 * will, property papers). Reused by VaultItemsView (inline per item) and
 * the Documents & Contacts tab.
 */
export function VaultDocuments({
  vaultItemId,
  documents,
}: {
  vaultItemId?: string;
  documents: VaultDocumentRow[];
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (vaultItemId) form.append("vaultItemId", vaultItemId);
      const res = await fetch("/api/vault/documents", { method: "POST", body: form });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          body?.error === "file_too_large"
            ? "That file is over the 4MB limit."
            : body?.error === "unsupported_type"
              ? "Only PDF, JPG, PNG, WEBP or HEIC files are supported."
              : "Couldn't upload that file.",
        );
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleDelete(id: string) {
    if (!(await undoableDelete("Deleting this document"))) return;
    await fetch(`/api/vault/documents/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      {documents.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-panel-alt px-3 py-2 text-sm"
            >
              <a
                href={`/api/vault/documents/${doc.id}/download`}
                className="min-w-0 truncate text-gold-light hover:underline"
                title={doc.file_name}
              >
                📎 {doc.title}
              </a>
              <div className="flex shrink-0 items-center gap-2 text-xs text-muted">
                <span>{formatFileSize(doc.file_size_bytes)}</span>
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  className="rounded-md border border-border-strong bg-panel px-1.5 py-0.5 font-medium text-neg hover:bg-panel-alt"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <label className="flex min-h-[36px] w-fit items-center gap-2 rounded-lg border border-dashed border-border-strong bg-panel-alt px-3 text-xs font-medium text-muted hover:text-text">
        {uploading ? "Uploading…" : "+ Upload document"}
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
          onChange={handleUpload}
          disabled={uploading}
          className="hidden"
        />
      </label>
      {error && <span className="text-xs text-neg">{error}</span>}
    </div>
  );
}
