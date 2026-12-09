import { beforeEach, describe, expect, it, vi } from "vitest";

const listUsers = vi.fn();
const createUser = vi.fn();

vi.mock("../db/config", () => ({
  isSupabaseConfigured: () => true,
  getSupabaseServiceClient: () => ({
    auth: { admin: { listUsers, createUser } },
  }),
}));

const { resolveSupabaseUserId, __resetSupabaseUserIdCacheForTests } = await import("./supabase-user-id");

beforeEach(() => {
  __resetSupabaseUserIdCacheForTests();
  listUsers.mockReset();
  createUser.mockReset();
});

describe("resolveSupabaseUserId", () => {
  it("returns the existing auth.users id when one is already found", async () => {
    listUsers.mockResolvedValue({ data: { users: [{ id: "existing-id", email: "a@x.com" }] }, error: null });

    const id = await resolveSupabaseUserId("a@x.com");

    expect(id).toBe("existing-id");
    expect(createUser).not.toHaveBeenCalled();
  });

  it("creates a new auth.users row when none exists yet", async () => {
    listUsers.mockResolvedValue({ data: { users: [] }, error: null });
    createUser.mockResolvedValue({ data: { user: { id: "new-id", email: "b@x.com" } }, error: null });

    const id = await resolveSupabaseUserId("b@x.com");

    expect(id).toBe("new-id");
    expect(createUser).toHaveBeenCalledWith({ email: "b@x.com", email_confirm: true });
  });

  it("recovers from a concurrent first-login race instead of throwing", async () => {
    // First listUsers call (before create) finds nobody; createUser loses
    // the race to another request and reports the email already exists;
    // the second listUsers call (recovery) now finds the winner's row.
    listUsers
      .mockResolvedValueOnce({ data: { users: [] }, error: null })
      .mockResolvedValueOnce({ data: { users: [{ id: "winner-id", email: "c@x.com" }] }, error: null });
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists", message: "already exists" } });

    const id = await resolveSupabaseUserId("c@x.com");

    expect(id).toBe("winner-id");
    expect(listUsers).toHaveBeenCalledTimes(2);
  });

  it("still throws a genuinely different createUser error", async () => {
    listUsers.mockResolvedValue({ data: { users: [] }, error: null });
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "unexpected_failure", message: "boom" } });

    await expect(resolveSupabaseUserId("d@x.com")).rejects.toMatchObject({ code: "unexpected_failure" });
  });

  it("caches the resolved id so a second call never re-queries Supabase", async () => {
    listUsers.mockResolvedValue({ data: { users: [{ id: "cached-id", email: "e@x.com" }] }, error: null });

    await resolveSupabaseUserId("e@x.com");
    await resolveSupabaseUserId("e@x.com");

    expect(listUsers).toHaveBeenCalledTimes(1);
  });
});
