"use client";

import { useMemo, useState } from "react";
import type { WordSentence } from "@/lib/db/word-sentences";
import { findWord, practiceStreak, sentenceUsesWord } from "@/lib/inspiration/daily";
import type { DailyWord } from "@/lib/inspiration/word-list";

const LONG_DATE = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function formatDateKey(dateKey: string): string {
  return LONG_DATE.format(new Date(`${dateKey}T00:00:00Z`));
}

/** The example sentence with the word itself picked out in gold. */
function Highlighted({ text, word }: { text: string; word: string }) {
  const stem = word.length > 4 ? word.replace(/(e|y)$/, "") : word;
  const parts = text.split(new RegExp(`(\\b${stem}[a-z]*)`, "i"));
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <b key={i} className="font-semibold not-italic text-gold-light">
            {p}
          </b>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function WordPanel({
  entry,
  index,
  dateKey,
  mine,
  onSaved,
  onDelete,
}: {
  entry: DailyWord;
  index: number;
  dateKey: string;
  mine: WordSentence[];
  onSaved: (s: WordSentence) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uses = draft.trim().length > 0 && sentenceUsesWord(draft, entry.word);
  const done = mine.length > 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const sentence = draft.trim();
    if (!sentence) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/word-sentences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: entry.word, date: dateKey, sentence }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { sentence: WordSentence };
      onSaved(data.sentence);
      setDraft("");
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className={`mj-word-card flex flex-col rounded-2xl border p-5 sm:p-6 ${done ? "mj-word-done" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-muted">Word {index + 1}</p>
          <h3 className="mj-word-title mt-1 break-words font-serif text-[34px] font-semibold leading-none sm:text-[40px]">
            {entry.word}
          </h3>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="font-mono text-[13px]">/{entry.say}/</span>
            <span className="rounded-full border border-gold-border bg-gold-wash px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-gold-light">
              {entry.partOfSpeech}
            </span>
          </p>
        </div>
        {done && (
          <span className="shrink-0 rounded-full border border-pos-border bg-pos-wash px-2.5 py-1 text-xs font-semibold text-pos">
            ✓ Practised
          </span>
        )}
      </div>

      <p className="mt-4 text-[15px] leading-relaxed text-text">{entry.meaning}</p>
      <p className="mt-2 border-l-2 border-gold-border pl-3 text-sm italic leading-relaxed text-muted">
        <Highlighted text={entry.example} word={entry.word} />
      </p>

      {mine.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {mine.map((s) => (
            <li key={s.id} className="mj-word-saved group flex items-start gap-2 rounded-lg bg-panel-alt px-3 py-2 text-sm">
              <span aria-hidden="true" className="mt-0.5 text-gold">✎</span>
              <span className="min-w-0 flex-1 text-text">
                <Highlighted text={s.sentence} word={entry.word} />
              </span>
              <button
                type="button"
                onClick={() => onDelete(s.id)}
                aria-label="Delete sentence"
                className="text-xs text-muted opacity-60 hover:text-neg group-hover:opacity-100"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={save} className="mt-auto pt-4">
        <label htmlFor={`wotd-${entry.word}`} className="mb-1.5 block text-xs font-semibold text-muted">
          {done ? "Write another sentence" : "Use it in your own sentence"}
        </label>
        <textarea
          id={`wotd-${entry.word}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(e);
          }}
          rows={2}
          maxLength={600}
          placeholder={`e.g. Something from your own day, with “${entry.word}”…`}
          className="w-full resize-y rounded-lg border border-border-strong bg-field px-3 py-2 text-sm text-text focus:border-gold"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className={`text-xs ${draft.trim() ? (uses ? "text-pos" : "text-warn") : "text-muted"}`}>
            {draft.trim() ? (uses ? `✓ Uses “${entry.word}”` : `Tip: include “${entry.word}”`) : error ?? "Saved to your word journal"}
          </span>
          <button
            type="submit"
            disabled={saving || !draft.trim()}
            className="mj-press min-h-[38px] rounded-lg border border-gold bg-gold px-4 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
        {error && draft.trim() && <p className="mt-1 text-xs text-neg">{error}</p>}
      </form>
    </article>
  );
}

/**
 * Word of the day (direct ask: "2 words to learn for today and its meaning
 * is shown and then give option to use them in my own sentence"). Two
 * words a day from the built-in list, the same all day; sentences are kept
 * so the journal below lets you look back over every past word.
 */
export function WordOfTheDay({
  dateKey,
  words,
  initialSentences,
}: {
  dateKey: string;
  words: DailyWord[];
  initialSentences: WordSentence[];
}) {
  const [sentences, setSentences] = useState(initialSentences);
  const [showJournal, setShowJournal] = useState(false);

  const streak = practiceStreak(
    sentences.map((s) => s.dateKey),
    dateKey,
  );
  const learnedWords = new Set(sentences.map((s) => s.word)).size;

  const journal = useMemo(() => {
    const byDate = new Map<string, Map<string, WordSentence[]>>();
    for (const s of sentences) {
      if (s.dateKey === dateKey) continue;
      const day = byDate.get(s.dateKey) ?? new Map<string, WordSentence[]>();
      day.set(s.word, [...(day.get(s.word) ?? []), s]);
      byDate.set(s.dateKey, day);
    }
    return [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [sentences, dateKey]);

  async function remove(id: string) {
    const prev = sentences;
    setSentences((list) => list.filter((s) => s.id !== id));
    const res = await fetch(`/api/word-sentences/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setSentences(prev);
  }

  return (
    <section id="word-of-the-day" aria-labelledby="wotd-title" className="scroll-mt-6">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-light">{formatDateKey(dateKey)}</p>
          <h2 id="wotd-title" className="font-serif text-[26px] font-semibold leading-tight text-text">
            Words of the day
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-border-strong px-2.5 py-1 text-muted">
            🔥 <b className="text-text">{streak}</b> day streak
          </span>
          <span className="rounded-full border border-border-strong px-2.5 py-1 text-muted">
            <b className="text-text">{learnedWords}</b> words used
          </span>
          <button
            type="button"
            onClick={() => setShowJournal((v) => !v)}
            aria-expanded={showJournal}
            className="mj-press rounded-full border border-gold-border bg-gold-wash px-3 py-1 font-semibold text-gold-light hover:border-gold"
          >
            {showJournal ? "Hide" : "Open"} word journal
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {words.map((w, i) => (
          <WordPanel
            key={w.word}
            entry={w}
            index={i}
            dateKey={dateKey}
            mine={sentences.filter((s) => s.dateKey === dateKey && s.word === w.word).reverse()}
            onSaved={(s) => setSentences((list) => [s, ...list])}
            onDelete={remove}
          />
        ))}
      </div>

      {showJournal && (
        <div className="mj-fade-in mt-5 rounded-2xl border border-border bg-panel p-5 sm:p-6">
          <h3 className="font-serif text-xl font-semibold text-text">Word journal</h3>
          <p className="mt-1 text-sm text-muted">Every past word you wrote with, newest first.</p>
          {journal.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Nothing here yet. Words you use today show up here from tomorrow.</p>
          ) : (
            <ol className="mt-4 flex flex-col divide-y divide-row-border">
              {journal.map(([day, byWord]) => (
                <li key={day} className="py-4 first:pt-0 last:pb-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-light">{formatDateKey(day)}</p>
                  <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {[...byWord.entries()].map(([word, list]) => {
                      const info = findWord(word);
                      return (
                        <div key={word} className="rounded-xl bg-panel-alt p-3">
                          <p className="font-serif text-lg font-semibold text-gold-light">
                            {word}
                            {info && <span className="ml-2 font-sans text-xs font-normal text-muted">{info.partOfSpeech}</span>}
                          </p>
                          {info && <p className="text-xs text-muted">{info.meaning}</p>}
                          <ul className="mt-2 flex flex-col gap-1.5">
                            {list.map((s) => (
                              <li key={s.id} className="group flex items-start gap-2 text-sm text-text">
                                <span aria-hidden="true" className="text-gold">✎</span>
                                <span className="min-w-0 flex-1">
                                  <Highlighted text={s.sentence} word={word} />
                                </span>
                                <button
                                  type="button"
                                  onClick={() => remove(s.id)}
                                  aria-label="Delete sentence"
                                  className="text-xs text-muted opacity-0 hover:text-neg group-hover:opacity-100 focus:opacity-100"
                                >
                                  ✕
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
