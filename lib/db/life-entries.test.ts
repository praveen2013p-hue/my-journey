import { beforeEach, describe, expect, it } from "vitest";
import { createLifeEntry, deleteLifeEntry, listLifeEntries, updateLifeEntry } from "./life-entries";
import { __resetStoreForTests } from "./local-store";

const USER_ID = "praveen2013p@gmail.com";

beforeEach(async () => {
  await __resetStoreForTests();
});

function entryInput(overrides: Partial<Parameters<typeof createLifeEntry>[1]> = {}) {
  return {
    category: "travel" as const,
    title: "Japan in cherry blossom season",
    note: null,
    location: null,
    start_date: null,
    end_date: null,
    cost: null,
    photo_url: null,
    price: null,
    link: null,
    priority: null,
    category_tag: null,
    target_date: null,
    ...overrides,
  };
}

describe("life entries", () => {
  it("creates an entry defaulting done to false", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput());
    expect(entry.done).toBe(false);
    expect(entry.category).toBe("travel");
  });

  it("lists entries oldest first", async () => {
    await createLifeEntry(USER_ID, entryInput({ title: "First" }));
    await createLifeEntry(USER_ID, entryInput({ title: "Second" }));
    const entries = await listLifeEntries(USER_ID);
    expect(entries.map((e) => e.title)).toEqual(["First", "Second"]);
  });

  it("is private - never mixes up entries between users", async () => {
    await createLifeEntry(USER_ID, entryInput());
    await createLifeEntry("other@example.com", entryInput({ title: "Someone else's dream" }));
    const entries = await listLifeEntries(USER_ID);
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe("Japan in cherry blossom season");
  });

  it("updates title, note and done", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput());
    const updated = await updateLifeEntry(USER_ID, entry.id, { done: true });
    expect(updated?.done).toBe(true);
    const [listed] = await listLifeEntries(USER_ID);
    expect(listed.done).toBe(true);
  });

  it("never updates another user's entry", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput());
    const result = await updateLifeEntry("other@example.com", entry.id, { done: true });
    expect(result).toBeNull();
  });

  it("deletes an entry", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput());
    await deleteLifeEntry(USER_ID, entry.id);
    expect(await listLifeEntries(USER_ID)).toHaveLength(0);
  });

  it("never deletes another user's entry", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput());
    await deleteLifeEntry("other@example.com", entry.id);
    expect(await listLifeEntries(USER_ID)).toHaveLength(1);
  });

  it("stores travel's category-specific fields", async () => {
    const entry = await createLifeEntry(
      USER_ID,
      entryInput({
        location: "Kyoto, Japan",
        start_date: "2026-03-20",
        end_date: "2026-03-28",
        cost: 1500,
        photo_url: "data:image/jpeg;base64,abc",
      }),
    );
    expect(entry.location).toBe("Kyoto, Japan");
    expect(entry.start_date).toBe("2026-03-20");
    expect(entry.end_date).toBe("2026-03-28");
    expect(entry.cost).toBe(1500);
    expect(entry.photo_url).toBe("data:image/jpeg;base64,abc");
  });

  it("stores wishlist's category-specific fields", async () => {
    const entry = await createLifeEntry(
      USER_ID,
      entryInput({ category: "wishlist", price: 999, link: "https://example.com", priority: "high" }),
    );
    expect(entry.price).toBe(999);
    expect(entry.link).toBe("https://example.com");
    expect(entry.priority).toBe("high");
  });

  it("stores dream/life's category_tag and target_date", async () => {
    const entry = await createLifeEntry(
      USER_ID,
      entryInput({ category: "dream", category_tag: "Career", target_date: "2027-01-01" }),
    );
    expect(entry.category_tag).toBe("Career");
    expect(entry.target_date).toBe("2027-01-01");
  });

  it("updates category-specific fields without touching unrelated ones", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput({ location: "Paris" }));
    const updated = await updateLifeEntry(USER_ID, entry.id, { cost: 2000 });
    expect(updated?.cost).toBe(2000);
    expect(updated?.location).toBe("Paris");
  });
});
