/**
 * Where backup files live: a PRIVATE Vercel Blob store (a different
 * provider from Supabase, so a problem with the database project can't
 * take the backups with it). Needs BLOB_READ_WRITE_TOKEN, which Vercel
 * adds by itself when a Blob store is connected to the project.
 *
 * Local dev without a token: a folder under the OS temp dir, so the whole
 * flow can be tried end to end.
 */

import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { del, get, head, list, put } from "@vercel/blob";

export interface StoredFile {
  pathname: string;
  uploadedAt: Date;
  size: number;
}

export interface BackupStore {
  kind: "vercel-blob" | "local";
  put(pathname: string, body: Buffer): Promise<void>;
  exists(pathname: string): Promise<boolean>;
  list(prefix: string): Promise<StoredFile[]>;
  get(pathname: string): Promise<Buffer | null>;
  remove(pathnames: string[]): Promise<void>;
}

const LOCAL_DIR = path.join(os.tmpdir(), "my-journey-dev-backups");

export function isBackupStoreConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN) || process.env.NODE_ENV !== "production";
}

function blobStore(): BackupStore {
  return {
    kind: "vercel-blob",
    async put(pathname, body) {
      await put(pathname, body, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/octet-stream",
      });
    },
    async exists(pathname) {
      try {
        await head(pathname);
        return true;
      } catch {
        return false;
      }
    },
    async list(prefix) {
      const out: StoredFile[] = [];
      let cursor: string | undefined;
      do {
        const page = await list({ prefix, cursor, limit: 1000 });
        for (const b of page.blobs) out.push({ pathname: b.pathname, uploadedAt: new Date(b.uploadedAt), size: b.size });
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return out;
    },
    async get(pathname) {
      const result = await get(pathname, { access: "private", useCache: false });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      return Buffer.from(await new Response(result.stream).arrayBuffer());
    },
    async remove(pathnames) {
      if (pathnames.length) await del(pathnames);
    },
  };
}

function localStore(): BackupStore {
  const full = (p: string) => path.join(LOCAL_DIR, p);
  return {
    kind: "local",
    async put(pathname, body) {
      await fs.mkdir(path.dirname(full(pathname)), { recursive: true });
      await fs.writeFile(full(pathname), body);
    },
    async exists(pathname) {
      return fs.stat(full(pathname)).then(
        () => true,
        () => false,
      );
    },
    async list(prefix) {
      const dir = full(prefix);
      const names = await fs.readdir(dir).catch(() => [] as string[]);
      return Promise.all(
        names.map(async (n) => {
          const st = await fs.stat(path.join(dir, n));
          return { pathname: `${prefix}${n}`, uploadedAt: st.mtime, size: st.size };
        }),
      );
    },
    async get(pathname) {
      return fs.readFile(full(pathname)).catch(() => null);
    },
    async remove(pathnames) {
      await Promise.all(pathnames.map((p) => fs.rm(full(p), { force: true })));
    },
  };
}

export function getBackupStore(): BackupStore {
  if (process.env.BLOB_READ_WRITE_TOKEN) return blobStore();
  if (process.env.NODE_ENV === "production") {
    throw new Error("No backup storage: connect a private Vercel Blob store (sets BLOB_READ_WRITE_TOKEN).");
  }
  return localStore();
}
