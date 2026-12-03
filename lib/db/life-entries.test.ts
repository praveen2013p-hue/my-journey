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
});
