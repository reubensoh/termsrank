import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { freeLeft, FREE_USED } from "@/lib/copy";

// Made up people and documents only.
const state = vi.hoisted(() => ({ viewer: null as null | { id: string; isAdmin: boolean }, allowance: null as null | number, used: 0, filters: [] as string[] }));
const db = {
  rpc: async (fn: string, args: Record<string, unknown>) => (
    state.filters.push(`${fn}(${args.p_viewer},${args.p_key})`), { data: Array.from({ length: state.used }, () => "2026-12-27T00:00:00Z") }
  ),
  from: (table: string) => {
    const q = {
      select: () => q,
      eq: (c: string, v: string) => (state.filters.push(`${table}.${c}=${v}`), q),
      or: (f: string) => (state.filters.push(`${table}.or(${f})`), q),
      then: (ok: (v: unknown) => void) => ok({ count: state.used }),
      maybeSingle: async () => ({ data: state.allowance === null ? null : { free_readings: state.allowance } }),
    };
    return q;
  },
};
// The search box uses the router; these tests render the page outside Next, so it is faked.
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/supabase/server", () => ({ getViewer: async () => state.viewer, serverClient: () => db }));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/readings-switch", async (real) => ({ ...(await real<typeof import("@/lib/readings-switch")>()), readingsOn: () => true }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ all: [], docs: [], upcoming: [], leagues: league.splitLeagues([]) }) };
});
const { freeReadingsLeft } = await import("@/lib/allowance");
const { default: Home } = await import("@/app/page");
const page = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));

describe("the free readings left", () => {
  it("count as the database counts: every reading but one that failed before the AI answered", async () => {
    state.filters = [];
    state.used = 1;
    expect(await freeReadingsLeft(db as never, { id: "p1", isAdmin: false })).toBe(2);
    expect(state.filters).toContain("member_used(p1,null)");
  });

  it("count links added under the same email by an account since deleted (27 Dec 2026)", async () => {
    const { memberKey } = await import("@/lib/member-key");
    state.filters = [];
    await freeReadingsLeft(db as never, { id: "p1", isAdmin: false, email: "Sam.Person+new@googlemail.com" });
    expect(state.filters).toContain(`member_used(p1,${memberKey("samperson@gmail.com")})`);
    // Never in a filter, which would put it in the request's address.
    expect(state.filters.some((f) => f.startsWith("documents."))).toBe(false);
  });

  it("follow what an admin set for the person, never below none, and are not counted for admins", async () => {
    state.allowance = 10;
    state.used = 4;
    expect(await freeReadingsLeft(db as never, { id: "p1", isAdmin: false })).toBe(6);
    state.used = 12;
    expect(await freeReadingsLeft(db as never, { id: "p1", isAdmin: false })).toBe(0);
    expect(await freeReadingsLeft(db as never, { id: "a1", isAdmin: true })).toBeNull();
    state.allowance = null;
  });

  it("read as signed, one reading singular, none as the used line", () => {
    expect(freeLeft(3)).toBe("You have 3 free readings left.");
    expect(freeLeft(1)).toBe("You have 1 free reading left.");
    expect(freeLeft(0)).toBe(FREE_USED);
  });

  it("show under the search box for a signed-in person, and not for anyone else", async () => {
    state.used = 0;
    state.viewer = { id: "p1", isAdmin: false };
    expect(await page()).toContain("You have 3 free readings left.");
    // The limit line already says it once.
    expect(await page({ problem: "limit" })).not.toContain(`<p class="small">${FREE_USED}</p>`);
    // The PO, 23 Dec 2026: the limit line gives a way on. Reworded and signed, 27 Dec 2026 (AFTER_LINK.home.limit).
    const limit = await page({ problem: "limit" });
    expect(limit).toContain("You&#x27;ve used your free readings.");
    expect(limit).toContain("You can still read anything already on the site.");
    state.viewer = { id: "a1", isAdmin: true };
    expect(await page()).not.toContain("free reading");
    state.viewer = null;
    expect(await page()).not.toContain("free readings left");
  });
});
