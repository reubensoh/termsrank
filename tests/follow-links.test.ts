import { beforeEach, describe, expect, it, vi } from "vitest";

// A made up database: every write is recorded. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({ held: {} as Record<string, { id: string; slug: string }>, inserts: [] as Record<string, unknown>[], updates: [] as Record<string, unknown>[], reads: [] as string[][] }));
vi.mock("@/lib/repeats", () => ({ findByAddress: async (_db: unknown, url: string) => state.held[url] ?? null }));

const db = {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { created_by: "tester", member_key: "tester-key" } }) }) }),
    insert: (value: Record<string, unknown>) => {
      state.inserts.push(value);
      return { select: () => ({ single: async () => ({ data: { id: `new-${state.inserts.length}` } }) }) };
    },
    update: (value: Record<string, unknown>) => ({
      eq: async (_c: string, id: string) => {
        state.updates.push({ ...value, id });
        return { error: null };
      },
    }),
  }),
};

const { followLinks } = await import("@/lib/follow-links");
const read = async (id: string, url: string) => {
  state.reads.push([id, url]);
};

beforeEach(() => Object.assign(state, { held: {}, inserts: [], updates: [], reads: [] }));

describe("a home page link (22 Dec 2026)", () => {
  it("reads the site's terms and privacy policy for the person who added it, and opens the terms", async () => {
    const done = await followLinks(db as never, "home", { terms: "https://shop.test/terms", privacy: "https://shop.test/privacy" }, read, async () => true);
    expect(done).toBe(true);
    // With the person's key too, so the pages count as theirs after their account is gone (27 Dec 2026).
    expect(state.inserts.map((r) => [r.url, r.created_by, r.member_key, r.status])).toEqual([
      ["https://shop.test/terms", "tester", "tester-key", "queued"],
      ["https://shop.test/privacy", "tester", "tester-key", "queued"],
    ]);
    expect(state.updates).toEqual([{ status: "failed", error: null, same_as: "new-1", id: "home" }]);
    expect(state.reads).toEqual([["new-1", "https://shop.test/terms"], ["new-2", "https://shop.test/privacy"]]);
  });

  it("never reads a page we hold again", async () => {
    state.held["https://shop.test/terms"] = { id: "t1", slug: "shop-terms" };
    await followLinks(db as never, "home", { terms: "https://shop.test/terms", privacy: "https://shop.test/privacy" }, read);
    expect(state.inserts.map((r) => r.url)).toEqual(["https://shop.test/privacy"]);
    expect(state.updates[0]).toMatchObject({ same_as: "t1" });
    expect(state.reads).toEqual([["new-1", "https://shop.test/privacy"]]);
  });

  it("opens the privacy policy when there are no terms", async () => {
    await followLinks(db as never, "home", { terms: null, privacy: "https://shop.test/privacy" }, read);
    expect(state.updates[0]).toMatchObject({ same_as: "new-1" });
  });

  it("reads only the terms when one more reading does not fit (the security audit)", async () => {
    const asked: unknown[] = [];
    const room = async (owner: unknown) => (asked.push(owner), false);
    expect(await followLinks(db as never, "home", { terms: "https://shop.test/terms", privacy: "https://shop.test/privacy" }, read, room)).toBe(true);
    expect(state.inserts.map((r) => r.url)).toEqual(["https://shop.test/terms"]);
    expect(state.reads).toEqual([["new-1", "https://shop.test/terms"]]);
    expect(asked).toEqual([{ created_by: "tester", member_key: "tester-key" }]);
  });

  it("asks nothing when the first page is one we hold", async () => {
    state.held["https://shop.test/terms"] = { id: "t1", slug: "shop-terms" };
    const room = async () => {
      throw new Error("not asked");
    };
    await followLinks(db as never, "home", { terms: "https://shop.test/terms", privacy: "https://shop.test/privacy" }, read, room);
    expect(state.reads).toEqual([["new-1", "https://shop.test/privacy"]]);
  });

  it("does nothing when nothing was found", async () => {
    expect(await followLinks(db as never, "home", { terms: null, privacy: null }, read)).toBe(false);
    expect(state.updates).toEqual([]);
  });
});
