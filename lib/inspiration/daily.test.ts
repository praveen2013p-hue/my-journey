import { describe, expect, it } from "vitest";
import {
  dayNumber,
  findWord,
  greetingFor,
  istClock,
  minutesToNextQuote,
  parseWordNoteRef,
  practiceStreak,
  quoteIndexFor,
  sentenceUsesWord,
  welcomeOpenState,
  wordNoteRef,
  wordsForDate,
} from "./daily";
import { WORDS } from "./word-list";

function addDays(dateKey: string, n: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

describe("word list", () => {
  it("has unique lowercase words and an even count", () => {
    const names = WORDS.map((w) => w.word);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((n) => n === n.toLowerCase() && /^[a-z-]+$/.test(n))).toBe(true);
    expect(WORDS.length % 2).toBe(0);
  });
  it("every example actually uses its word", () => {
    for (const w of WORDS) expect(sentenceUsesWord(w.example, w.word), w.word).toBe(true);
  });
});

describe("istClock", () => {
  it("shifts to India time", () => {
    // 2026-12-09 20:00 UTC = 2026-12-10 01:30 IST
    const c = istClock(Date.UTC(2026, 11, 9, 20, 0));
    expect(c).toEqual({ dateKey: "2026-12-10", hour: 1, minuteOfDay: 90 });
  });
});

describe("wordsForDate", () => {
  it("gives two different words that stay the same for the date", () => {
    const [a, b] = wordsForDate("2026-12-09");
    expect(a.word).not.toBe(b.word);
    expect(wordsForDate("2026-12-09").map((w) => w.word)).toEqual([a.word, b.word]);
  });
  it("doesn't repeat a word until the whole list is used", () => {
    const seen = new Set<string>();
    const days = WORDS.length / 2;
    for (let i = 0; i < days; i++) for (const w of wordsForDate(addDays("2026-12-09", i))) seen.add(w.word);
    expect(seen.size).toBe(WORDS.length);
  });
  it("changes from one day to the next", () => {
    expect(wordsForDate("2026-12-09")[0].word).not.toBe(wordsForDate("2026-12-10")[0].word);
  });
});

describe("quotes", () => {
  it("moves to a new quote each hour and wraps", () => {
    const n = 50;
    const a = quoteIndexFor(n, "2026-12-09", 9);
    expect(quoteIndexFor(n, "2026-12-09", 10)).toBe((a + 1) % n);
    expect(quoteIndexFor(n, "2026-12-09", 9)).toBe(a);
    expect(quoteIndexFor(0, "2026-12-09", 9)).toBe(0);
  });
  it("counts minutes to the next change", () => {
    expect(minutesToNextQuote(9 * 60 + 15)).toBe(45);
    expect(minutesToNextQuote(9 * 60)).toBe(60);
  });
  it("greets by time of day", () => {
    expect(greetingFor(7)).toBe("Good morning");
    expect(greetingFor(13)).toBe("Good afternoon");
    expect(greetingFor(19)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Burning the midnight oil");
  });
});

describe("sentences", () => {
  it("spots the word and its common forms", () => {
    expect(sentenceUsesWord("I persevered through the week.", "persevere")).toBe(true);
    expect(sentenceUsesWord("She was so Resilient!", "resilient")).toBe(true);
    expect(sentenceUsesWord("A calm day.", "equanimity")).toBe(false);
  });
  it("round-trips the note reference", () => {
    const ref = wordNoteRef("2026-12-09", "Zeal");
    expect(ref).toBe("word-of-day:2026-12-09:zeal");
    expect(parseWordNoteRef(ref)).toEqual({ dateKey: "2026-12-09", word: "zeal" });
    expect(parseWordNoteRef("p. 42")).toBeNull();
    expect(parseWordNoteRef(null)).toBeNull();
    expect(findWord("ZEAL")?.partOfSpeech).toBe("noun");
  });
  it("counts the practice streak", () => {
    expect(practiceStreak(["2026-12-09", "2026-12-08", "2026-12-07", "2026-12-05"], "2026-12-09")).toBe(3);
    expect(practiceStreak(["2026-12-08", "2026-12-07"], "2026-12-09")).toBe(2);
    expect(practiceStreak(["2026-12-06"], "2026-12-09")).toBe(0);
    expect(dayNumber("1970-01-02")).toBe(1);
  });
});

describe("welcomeOpenState", () => {
  it("is null when there are no quotes", () => {
    expect(welcomeOpenState(0, Date.UTC(2026, 11, 11, 3, 0))).toBeNull();
  });

  it("picks a quote in range and greets by the IST hour", () => {
    // 03:00 UTC = 08:30 IST, a Friday.
    const s = welcomeOpenState(5, Date.UTC(2026, 11, 11, 3, 0), 0.999999);
    expect(s?.index).toBe(4);
    expect(s?.greeting).toBe("Good morning");
    expect(s?.dateLabel).toContain("Friday");
    expect(welcomeOpenState(5, Date.UTC(2026, 11, 11, 3, 0), 0)?.index).toBe(0);
  });
});
