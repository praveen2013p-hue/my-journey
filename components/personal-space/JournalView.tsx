"use client";

import { useRouter } from "next/navigation";
import { Fragment, useMemo, useRef, useState } from "react";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import {
  buildArchive,
  excerpt,
  labelCounts,
  parseMarkdown,
  readingMinutes,
  wordCount,
  type InlineSpan,
  type MarkdownBlock,
} from "@/lib/personal-space/journal";
import { destinationGradient } from "@/lib/personal-space/travel";
import { compressImageToDataUrl } from "./LifeCategoryView";
import { undoableDelete } from "@/lib/toast";

/*
 * Journal = Personal Space's blog (Blogspot-style). Posts are life_entries
 * rows in the 'life' category: title, note (Markdown-lite body),
 * category_tag (label), photo_url (cover), start_date (post date, so an
 * old post can be back-dated; falls back to created_at).
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Mode = { kind: "list" } | { kind: "read"; id: string } | { kind: "compose"; id: string | null };
type Filter = { kind: "all" } | { kind: "label"; label: string } | { kind: "month"; year: number; month: number };

function postDate(p: LifeEntryRow): string {
  return p.start_date ? `${p.start_date}T12:00:00` : p.created_at;
}

function longDate(p: LifeEntryRow): string {
  return new Date(postDate(p)).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function shortDate(p: LifeEntryRow): string {
  return new Date(postDate(p)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function Spans({ spans }: { spans: InlineSpan[] }) {
  return (
    <>
      {spans.map((s, i) =>
        s.kind === "bold" ? <strong key={i}>{s.text}</strong> : s.kind === "italic" ? <em key={i}>{s.text}</em> : <Fragment key={i}>{s.text}</Fragment>,
      )}
    </>
  );
}

function Prose({ blocks }: { blocks: MarkdownBlock[] }) {
  const firstPara = blocks.findIndex((b) => b.kind === "p");
  return (
    <div className="ps-prose">
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "h2":
            return <h2 key={i}><Spans spans={b.spans} /></h2>;
          case "h3":
            return <h3 key={i}><Spans spans={b.spans} /></h3>;
          case "quote":
            return <blockquote key={i}><Spans spans={b.spans} /></blockquote>;
          case "hr":
            return <hr key={i} />;
          case "ul":
            return (
              <ul key={i}>
                {b.items.map((item, j) => (
                  <li key={j}><Spans spans={item} /></li>
                ))}
              </ul>
            );
          default: {
            const drop = i === firstPara;
            return (
              <p key={i} className={drop ? "ps-dropcap" : undefined}>
                <Spans spans={b.spans} />
              </p>
            );
          }
        }
      })}
    </div>
  );
}

function Cover({ post, className }: { post: LifeEntryRow; className: string }) {
  if (post.photo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={post.photo_url} alt="" className={`${className} object-cover`} />;
  }
  return (
    <div className={`${className} flex items-end p-4`} style={{ background: destinationGradient(post.title) }}>
      <span className="font-serif text-4xl leading-none text-white/35">❝</span>
    </div>
  );
}

function Composer({ post, labels, onDone }: { post: LifeEntryRow | null; labels: string[]; onDone: (id: string | null) => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.note ?? "");
  const [label, setLabel] = useState(post?.category_tag ?? "");
  const [date, setDate] = useState(post?.start_date ?? "");
  const [cover, setCover] = useState(post?.photo_url ?? "");
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  function wrap(before: string, after = before, linePrefix = false) {
    const el = textRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = body.slice(s, e) || (linePrefix ? "" : "text");
    let next: string;
    if (linePrefix) {
      const lineStart = body.lastIndexOf("\n", s - 1) + 1;
      next = body.slice(0, lineStart) + before + body.slice(lineStart);
    } else {
      next = body.slice(0, s) + before + selected + after + body.slice(e);
    }
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = linePrefix ? s + before.length : s + before.length + selected.length;
      el.setSelectionRange(linePrefix ? pos : s + before.length, pos);
    });
  }

  async function handleCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCover(await compressImageToDataUrl(file, 1600, 0.78));
    } catch {
      setError("Couldn't use that photo - try another.");
    }
  }

  async function publish() {
    if (!title.trim()) {
      setError("Give the post a title.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload = {
      title: title.trim(),
      note: body.trim() || null,
      category_tag: label.trim() || null,
      start_date: date || null,
      photo_url: cover || null,
    };
    try {
      const res = post
        ? await fetch(`/api/life-entries/${post.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        : await fetch("/api/life-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: "life", ...payload }) });
      if (!res.ok) throw new Error("Couldn't save the post.");
      const json = (await res.json().catch(() => null)) as { entry?: LifeEntryRow } | null;
      router.refresh();
      onDone(json?.entry?.id ?? post?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const tools: Array<[string, string]> = [
    ["B", "Bold"],
    ["I", "Italic"],
    ["H", "Heading"],
    ["❝", "Quote"],
    ["•", "Bullet list"],
    ["—", "Divider"],
  ];
  function applyTool(name: string) {
    if (name === "Bold") wrap("**");
    else if (name === "Italic") wrap("*");
    else if (name === "Heading") wrap("## ", "", true);
    else if (name === "Quote") wrap("> ", "", true);
    else if (name === "Bullet list") wrap("- ", "", true);
    else setBody((b) => `${b.trimEnd()}\n\n---\n\n`);
  }
  const words = wordCount(body);

  return (
    <div className="mj-fade-in overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
        <p className="text-sm text-muted">{post ? "Editing post" : "New post"}</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onDone(post?.id ?? null)} className="rounded-lg px-3 py-1.5 text-sm text-muted hover:text-text">
            Cancel
          </button>
          <button type="button" onClick={() => setPreview((v) => !v)} className="rounded-lg border border-border-strong px-3 py-1.5 text-sm font-medium hover:bg-panel-alt">
            {preview ? "Keep writing" : "Preview"}
          </button>
          <button
            type="button"
            onClick={publish}
            disabled={saving}
            className="rounded-lg border border-gold bg-gold px-4 py-1.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
          >
            {saving ? "Publishing…" : post ? "Update" : "Publish"}
          </button>
        </div>
      </div>

      {cover && (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover} alt="" className="h-56 w-full object-cover" />
          <button type="button" onClick={() => setCover("")} className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
            Remove cover
          </button>
        </div>
      )}

      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-5 py-6">
        {preview ? (
          <>
            <h1 className="font-serif text-4xl font-semibold leading-tight">{title || "Untitled"}</h1>
            <Prose blocks={parseMarkdown(body)} />
          </>
        ) : (
          <>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title"
              autoFocus
              className="w-full border-0 bg-transparent font-serif text-4xl font-semibold leading-tight text-text outline-none placeholder:text-muted/50"
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                list="journal-labels"
                placeholder="Label (e.g. Family, Thoughts)"
                className="min-h-[36px] w-52 rounded-full border border-border-strong bg-field px-3.5 text-sm text-text"
              />
              <datalist id="journal-labels">
                {labels.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
              <label className="flex min-h-[36px] items-center gap-2 rounded-full border border-border-strong bg-field px-3.5 text-xs text-muted">
                Date
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="bg-transparent text-sm text-text" />
              </label>
              <label className="flex min-h-[36px] cursor-pointer items-center rounded-full border border-border-strong bg-field px-3.5 text-xs text-muted hover:text-text">
                🖼 {cover ? "Change cover" : "Add cover photo"}
                <input type="file" accept="image/*" onChange={handleCover} className="hidden" />
              </label>
            </div>
            <div className="sticky top-0 z-10 flex gap-1 rounded-lg border border-border bg-panel-alt p-1">
              {tools.map(([icon, name]) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={name}
                  onClick={() => applyTool(name)}
                  className={`h-8 min-w-8 rounded-md px-2 text-sm text-muted hover:bg-panel hover:text-text ${icon === "B" ? "font-bold" : icon === "I" ? "italic" : ""}`}
                >
                  {icon}
                </button>
              ))}
            </div>
            <textarea
              ref={textRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={16}
              placeholder={"Tell the story…\n\n## A heading\n> A line worth remembering\n- a list item"}
              className="min-h-[340px] w-full resize-y rounded-lg border-0 bg-transparent font-serif text-lg leading-relaxed text-text outline-none placeholder:text-muted/50"
            />
          </>
        )}
        <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
          <span>
            {words} words · {readingMinutes(body) || 0} min read
          </span>
          {error && <span className="text-neg">{error}</span>}
        </div>
      </div>
    </div>
  );
}

function Reader({ post, prev, next, onOpen, onEdit, onBack }: {
  post: LifeEntryRow;
  prev: LifeEntryRow | null;
  next: LifeEntryRow | null;
  onOpen: (id: string) => void;
  onEdit: () => void;
  onBack: () => void;
}) {
  const router = useRouter();
  async function remove() {
    if (!(await undoableDelete(`Deleting "${post.title}"`))) return;
    await fetch(`/api/life-entries/${post.id}`, { method: "DELETE" });
    router.refresh();
    onBack();
  }
  return (
    <article className="mj-fade-in overflow-hidden rounded-2xl border border-border bg-panel">
      <div className="relative">
        <Cover post={post} className="h-64 w-full sm:h-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <button type="button" onClick={onBack} className="absolute left-4 top-4 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-black/70">
          ← All posts
        </button>
      </div>
      <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-light">{post.category_tag ?? "Journal"}</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-tight sm:text-5xl">{post.title}</h1>
        <p className="mt-3 text-sm text-muted">
          {longDate(post)} · {readingMinutes(post.note) || 1} min read
        </p>
        <div className="my-7 h-px bg-border" />
        {post.note ? <Prose blocks={parseMarkdown(post.note)} /> : <p className="text-muted">This post has no words yet.</p>}
        <div className="mt-10 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm">
          <div className="flex gap-2">
            <button type="button" onClick={onEdit} className="rounded-lg border border-border-strong px-3 py-1.5 font-medium hover:bg-panel-alt">
              ✎ Edit
            </button>
            <button type="button" onClick={remove} className="rounded-lg border border-border-strong px-3 py-1.5 font-medium text-neg hover:bg-panel-alt">
              Delete
            </button>
          </div>
        </div>
        <nav className="mt-6 grid grid-cols-2 gap-3">
          {[
            ["← Newer post", prev],
            ["Older post →", next],
          ].map(([label, p], i) =>
            p ? (
              <button
                key={i}
                type="button"
                onClick={() => onOpen((p as LifeEntryRow).id)}
                className={`rounded-xl border border-border px-4 py-3 hover:border-gold-border ${i ? "text-right" : "text-left"}`}
              >
                <span className="block text-xs text-muted">{label as string}</span>
                <span className="font-serif text-lg font-semibold">{(p as LifeEntryRow).title}</span>
              </button>
            ) : (
              <span key={i} />
            ),
          )}
        </nav>
      </div>
    </article>
  );
}

function PostCard({ post, featured, onOpen }: { post: LifeEntryRow; featured?: boolean; onOpen: () => void }) {
  if (featured) {
    return (
      <button type="button" onClick={onOpen} className="ps-trip-card group relative block w-full overflow-hidden rounded-2xl border border-border text-left">
        <div className="overflow-hidden">
          <Cover post={post} className="ps-trip-media h-72 w-full sm:h-80" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f1d898]">Latest · {post.category_tag ?? "Journal"}</p>
          <h2 className="mt-1 font-serif text-3xl font-semibold leading-tight sm:text-4xl">{post.title}</h2>
          <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-white/80">{excerpt(post.note, 220)}</p>
          <p className="mt-3 text-xs text-white/70">
            {shortDate(post)} · {readingMinutes(post.note) || 1} min read · <span className="underline">Continue reading</span>
          </p>
        </div>
      </button>
    );
  }
  return (
    <button type="button" onClick={onOpen} className="ps-trip-card group flex w-full gap-4 overflow-hidden rounded-2xl border border-border bg-panel p-3 text-left">
      <div className="h-28 w-36 shrink-0 overflow-hidden rounded-xl">
        <Cover post={post} className="ps-trip-media h-full w-full" />
      </div>
      <div className="min-w-0 py-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light">{post.category_tag ?? "Journal"}</p>
        <h3 className="mt-0.5 font-serif text-xl font-semibold leading-snug group-hover:text-gold-light">{post.title}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted">{excerpt(post.note, 160)}</p>
        <p className="mt-1.5 text-xs text-muted">
          {shortDate(post)} · {readingMinutes(post.note) || 1} min read
        </p>
      </div>
    </button>
  );
}

export function JournalView({ entries }: { entries: LifeEntryRow[] }) {
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [openYear, setOpenYear] = useState<number | null>(null);

  const posts = useMemo(() => [...entries].sort((a, b) => (postDate(a) < postDate(b) ? 1 : -1)), [entries]);
  const labels = useMemo(() => labelCounts(posts.map((p) => p.category_tag)), [posts]);
  const archive = useMemo(() => buildArchive(posts.map(postDate)), [posts]);
  const totalWords = posts.reduce((s, p) => s + wordCount(p.note), 0);

  const visible = posts.filter((p) => {
    if (filter.kind === "label") return p.category_tag === filter.label;
    if (filter.kind === "month") {
      const d = new Date(postDate(p));
      return d.getFullYear() === filter.year && d.getMonth() === filter.month;
    }
    return true;
  });

  function show(next: Mode) {
    setMode(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (mode.kind === "compose") {
    const post = mode.id ? posts.find((p) => p.id === mode.id) ?? null : null;
    return <Composer post={post} labels={labels.map(([l]) => l)} onDone={(id) => show(id ? { kind: "read", id } : { kind: "list" })} />;
  }

  if (mode.kind === "read") {
    const i = posts.findIndex((p) => p.id === mode.id);
    if (i >= 0) {
      return (
        <Reader
          post={posts[i]}
          prev={posts[i - 1] ?? null}
          next={posts[i + 1] ?? null}
          onOpen={(id) => show({ kind: "read", id })}
          onEdit={() => show({ kind: "compose", id: posts[i].id })}
          onBack={() => show({ kind: "list" })}
        />
      );
    }
  }

  const filterLabel =
    filter.kind === "label" ? `Posts labelled “${filter.label}”` : filter.kind === "month" ? `Posts from ${MONTHS[filter.month]} ${filter.year}` : null;

  return (
    <div className="flex flex-col gap-5">
      <header className="relative overflow-hidden rounded-2xl border border-border bg-panel px-6 py-8 sm:px-10">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-gold-wash-strong blur-3xl" />
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-light">The Journal</p>
        <h2 className="mt-1 font-serif text-4xl font-semibold sm:text-5xl">Notes from my journey</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">Stories, thoughts and moments worth keeping - written for me, read at leisure.</p>
        <button
          type="button"
          onClick={() => show({ kind: "compose", id: null })}
          className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-full border border-gold bg-gold px-5 text-sm font-semibold text-bg hover:bg-gold-hover"
        >
          ✎ Write a new post
        </button>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        <section aria-label="Posts" className="flex min-w-0 flex-col gap-4">
          {filterLabel && (
            <div className="flex items-center justify-between rounded-xl border border-gold-border bg-gold-wash px-4 py-2.5 text-sm">
              <span>
                {filterLabel} · {visible.length}
              </span>
              <button type="button" onClick={() => setFilter({ kind: "all" })} className="text-xs font-medium text-gold-light hover:underline">
                Show all posts
              </button>
            </div>
          )}
          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-panel/60 px-6 py-14 text-center">
              <p className="font-serif text-2xl">A blank page.</p>
              <p className="mt-1 text-sm text-muted">Your first post is one click away.</p>
            </div>
          ) : (
            visible.map((p, i) => (
              <PostCard key={p.id} post={p} featured={i === 0 && filter.kind === "all"} onOpen={() => show({ kind: "read", id: p.id })} />
            ))
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <section className="rounded-2xl border border-border bg-panel p-4">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">At a glance</h4>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div>
                <p className="font-serif text-2xl font-semibold">{posts.length}</p>
                <p className="text-xs text-muted">posts</p>
              </div>
              <div>
                <p className="font-serif text-2xl font-semibold">{totalWords.toLocaleString("en-IN")}</p>
                <p className="text-xs text-muted">words written</p>
              </div>
            </div>
          </section>

          {labels.length > 0 && (
            <section className="rounded-2xl border border-border bg-panel p-4">
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Labels</h4>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {labels.map(([l, n]) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setFilter({ kind: "label", label: l })}
                    className={`rounded-full border px-2.5 py-1 text-xs ${
                      filter.kind === "label" && filter.label === l ? "border-gold bg-gold text-bg" : "border-border-strong text-muted hover:text-text"
                    }`}
                  >
                    {l} <span className="opacity-60">({n})</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {archive.length > 0 && (
            <section className="rounded-2xl border border-border bg-panel p-4">
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Blog archive</h4>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {archive.map((y, yi) => {
                  const expanded = openYear === null ? yi === 0 : openYear === y.year;
                  return (
                    <li key={y.year}>
                      <button type="button" onClick={() => setOpenYear(expanded ? -1 : y.year)} className="flex w-full items-center gap-1.5 py-0.5 text-left hover:text-gold-light">
                        <span className="w-3 text-xs text-muted">{expanded ? "▾" : "▸"}</span>
                        {y.year} <span className="text-xs text-muted">({y.count})</span>
                      </button>
                      {expanded && (
                        <ul className="ml-4 border-l border-border pl-3">
                          {y.months.map((m) => (
                            <li key={m.month}>
                              <button
                                type="button"
                                onClick={() => setFilter({ kind: "month", year: y.year, month: m.month })}
                                className="py-0.5 text-muted hover:text-text"
                              >
                                {MONTHS[m.month]} <span className="text-xs">({m.count})</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
