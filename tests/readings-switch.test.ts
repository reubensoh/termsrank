import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readingsOn } from "@/lib/readings-switch";

// ---- The switch itself ----

describe("readingsOn", () => {
  it("is on only for the exact word true", () => {
    expect(readingsOn({ READINGS_ENABLED: "true" })).toBe(true);
    for (const v of [undefined, "", "false", "TRUE", "True", "1", "yes", " true"]) {
      expect(readingsOn({ READINGS_ENABLED: v })).toBe(false);
    }
  });
});

// ---- The server actions, with every outside call faked ----

class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}

const state = vi.hoisted(() => ({
  existing: null as null | { id?: string; slug: string },
  newer: null as null | { slug: string },
  viewer: null as null | { id: string; email: string; isAdmin: boolean },
  writes: [] as { table: string; op: string }[],
  payloads: [] as unknown[],
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  made: "doc-1" as string | null,
  // Set to make an update not hold, as a paste's "reading" mark did not on 26 Dec 2026.
  markFails: false,
  // Addresses whose name was looked up (DNS).
  lookups: [] as string[],
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/replacement-of", () => ({ replacementOf: async () => state.newer }));
vi.mock("@/lib/run-reading", () => ({ runReading: vi.fn() }));
// The address we hold is the one the test sets (the repeat check's own rules are tested in repeats.test.ts).
vi.mock("@/lib/repeats", async (real) => ({ ...(await real<typeof import("@/lib/repeats")>()), findByAddress: async () => state.existing }));
vi.mock("@/lib/fetch-doc", () => ({
  plainUrl: (raw: string) => new URL(raw),
  checkedUrl: async (raw: string) => (state.lookups.push(raw), new URL(raw)),
  countWords: (t: string) => t.split(/\s+/).filter(Boolean).length,
}));
vi.mock("@/lib/supabase/server", () => {
  // A chain that answers reads with state.existing and records every write.
  // After an update, a read answers with the row as written (its status), unless state.markFails says it did not hold.
  const chain = (table: string, updated?: Record<string, unknown>): unknown =>
    new Proxy(
      {},
      {
        get(_t, prop: string) {
          if (prop === "then") return undefined;
          if (["insert", "upsert", "update", "delete"].includes(prop)) {
            return (values?: unknown) => {
              state.writes.push({ table, op: prop });
              state.payloads.push(values);
              return chain(table, prop === "update" ? (values as Record<string, unknown>) : undefined);
            };
          }
          if (prop === "maybeSingle" || prop === "single")
            return async () =>
              updated ? (state.markFails ? { data: null, error: { message: "not held" } } : { data: { status: updated.status }, error: null }) : { data: state.existing, error: null };
          return () => chain(table, updated);
        },
      },
    );
  return {
    serverClient: () => ({
      from: (table: string) => chain(table),
      rpc: async (fn: string, args: Record<string, unknown>) => {
        state.calls.push({ fn, args });
        return { data: state.made, error: null };
      },
    }),
    getViewer: async () => state.viewer,
  };
});

const { search, readMany, readPasted, runBundleTrial } = await import("@/app/actions");

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

async function landing(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof Redirect) return e.to;
    throw e;
  }
  throw new Error("expected a redirect");
}

const LONG_TEXT = Array.from({ length: 250 }, (_, i) => `word${i}`).join(" ");

describe("with readings off", () => {
  beforeEach(() => {
    vi.stubEnv("READINGS_ENABLED", "false");
    state.existing = null;
    state.viewer = null;
    state.writes = [];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a new link shows the off line, writes nothing and asks nobody to sign in", async () => {
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/?problem=off");
    expect(state.writes).toEqual([]);
  });

  it("a bare new link is treated the same way", async () => {
    expect(await landing(search(form({ q: "example.com/terms" })))).toBe("/?problem=off");
    expect(state.writes).toEqual([]);
  });

  it("a signed-in non-admin with a new link also writes nothing", async () => {
    state.viewer = { id: "u2", email: "member@example.test", isAdmin: false };
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/?problem=off");
    expect(state.writes).toEqual([]);
  });

  it("a link already read still opens its page", async () => {
    state.existing = { slug: "example-com-terms-ab12" };
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/d/example-com-terms-ab12?seen=1");
    expect(state.writes).toEqual([]);
  });

  it("a link to a page whose newer version is in force opens the newer one", async () => {
    state.existing = { id: "old", slug: "shop-terms" };
    state.newer = { slug: "shop-terms2026" };
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/d/shop-terms2026?seen=1");
    state.newer = null;
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/d/shop-terms?seen=1");
  });

  it("a name still searches the table", async () => {
    expect(await landing(search(form({ q: "Linear" })))).toBe("/?q=Linear");
  });

  it("the admin batch writes nothing", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    expect(await landing(readMany(form({ links: "https://a.com/terms https://b.com/privacy" })))).toBe("/admin?problem=off");
    expect(state.writes).toEqual([]);
  });

  it("the admin paste writes nothing", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, how: "reader" })))).toBe("/admin?problem=off");
    expect(state.writes).toEqual([]);
  });

  it("a non-admin still cannot reach the admin actions", async () => {
    state.viewer = { id: "u2", email: "member@example.test", isAdmin: false };
    expect(await landing(readMany(form({ links: "https://a.com/terms" })))).toBe("/");
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, how: "reader" })))).toBe("/");
    expect(await landing(runBundleTrial(form({ id: "a" })))).toBe("/");
  });

  it("the bundle trial reads nothing while readings are off (27 Dec 2026)", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    expect(await landing(runBundleTrial(form({ id: "a" })))).toBe("/admin/bundle?problem=off");
    expect(state.writes).toEqual([]);
  });
});

describe("with readings on", () => {
  beforeEach(() => {
    vi.stubEnv("READINGS_ENABLED", "true");
    state.markFails = false;
    state.existing = null;
    state.viewer = null;
    state.writes = [];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("a signed-out visitor with a new link is asked to sign in, as before", async () => {
    state.lookups = [];
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/sign-in?problem=needed");
    expect(state.writes).toEqual([]);
    // No name is looked up for someone not signed in (the security audit).
    expect(state.lookups).toEqual([]);
  });

  it("a signed-in member's new link is looked up before it is added", async () => {
    state.lookups = [];
    state.calls = [];
    state.viewer = { id: "u2", email: "member@example.test", isAdmin: false };
    await landing(search(form({ q: "https://example.com/terms" })));
    expect(state.lookups).toEqual(["https://example.com/terms"]);
    state.calls = [];
    state.payloads = [];
  });

  it("an admin's paste marks the document as being read before its page opens (21 Dec 2026)", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    state.existing = { id: "doc-9", slug: "a-terms" };
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, how: "reader" })))).toBe("/d/a-terms");
    expect(state.writes).toEqual([{ table: "documents", op: "update" }]);
  });

  it("an admin's paste reads nothing, and says so, when the mark as being read does not hold (26 Dec 2026)", async () => {
    const { after } = await import("next/server");
    vi.mocked(after).mockClear();
    state.viewer = { id: "u1", email: "", isAdmin: true };
    state.existing = { id: "doc-9", slug: "a-terms" };
    state.markFails = true;
    const back = "/d/a-terms";
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, how: "reader", back })))).toBe("/d/a-terms?problem=save#paste");
    expect(after).not.toHaveBeenCalled();
  });

  it("an admin says how they got a pasted text, and it is kept with the document (21 Dec 2026)", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    state.existing = { id: "doc-9", slug: "a-terms" };
    state.payloads = [];
    for (const how of [undefined, "", "scraped"]) {
      const fields: Record<string, string> = { url: "https://a.com/terms", text: LONG_TEXT };
      if (how !== undefined) fields.how = how;
      state.writes = [];
      expect(await landing(readPasted(form(fields)))).toBe("/admin?problem=how");
      expect(state.writes).toEqual([]);
    }
    for (const how of ["page", "reader", "pdf", "other"]) {
      state.payloads = [];
      expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, how })))).toBe("/d/a-terms");
      expect(state.payloads).toEqual([{ status: "reading", error: null, paste_how: how }]);
    }
  });

  it("sends a problem back to the reading's page when the paste box sat there, and never anywhere else (23 Dec 2026)", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    state.existing = { id: "doc-9", slug: "a-terms" };
    state.writes = [];
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: "Too short.", how: "page", back: "/d/a-terms" })))).toBe("/d/a-terms?problem=short#paste");
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, back: "/d/a-terms" })))).toBe("/d/a-terms?problem=how#paste");
    for (const back of ["https://evil.test/d/a", "//evil.test", "/account/reset", "/d/../admin"]) {
      expect(await landing(readPasted(form({ url: "https://a.com/terms", text: "Too short.", how: "page", back })))).toBe("/admin?problem=short");
    }
    expect(state.writes).toEqual([]);
  });

  it("an admin may paste a page whose site refused our reader (22 Dec 2026)", async () => {
    state.viewer = { id: "u1", email: "", isAdmin: true };
    state.existing = { id: "doc-9", slug: "a-terms", site_refused: true } as never;
    expect(await landing(readPasted(form({ url: "https://a.com/terms", text: LONG_TEXT, how: "reader" })))).toBe("/d/a-terms");
  });

  it("a page we hold already, at a slightly different address, is not read again (21 Dec 2026)", async () => {
    state.viewer = { id: "a", email: "a@b.c", isAdmin: true };
    state.existing = { id: "doc-9", slug: "a-terms" };
    state.writes = [];
    expect(await landing(readMany(form({ links: "https://www.a.com/terms/?utm_source=x" })))).toBe("/admin?queued=0");
    expect(await landing(search(form({ q: "https://www.a.com/terms/?utm_source=x" })))).toBe("/d/a-terms?seen=1");
    expect(state.writes).toEqual([]);
  });

  it("a link we leave out adds nothing, from the search box or the admin list", async () => {
    state.viewer = { id: "a", email: "a@b.c", isAdmin: true };
    expect(await landing(search(form({ q: "https://telegram.org/tos?x=1" })))).toBe("/?problem=address");
    expect(await landing(readMany(form({ links: "https://telegram.org/tos" })))).toBe("/admin?queued=0");
    expect([state.calls, state.writes]).toEqual([[], []]);
  });

  it("a new link is counted and added in one database step, with no limit for an admin", async () => {
    state.calls = [];
    state.made = "doc-1";
    state.viewer = { id: "u2", email: "member@example.test", isAdmin: false };
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toMatch(/^\/d\/example\.com-terms-/);
    state.viewer = { id: "u1", email: "", isAdmin: true };
    await landing(search(form({ q: "https://example.com/terms" })));
    expect(state.calls.map((c) => [c.fn, c.args.p_viewer, c.args.p_limit])).toEqual([
      ["add_document", "u2", 3],
      ["add_document", "u1", null],
    ]);
    expect(state.writes).toEqual([]);
  });

  it("nothing is read once the limit is reached", async () => {
    const { after } = await import("next/server");
    vi.mocked(after).mockClear();
    state.made = null;
    state.viewer = { id: "u2", email: "member@example.test", isAdmin: false };
    expect(await landing(search(form({ q: "https://example.com/terms" })))).toBe("/?problem=limit");
    expect(after).not.toHaveBeenCalled();
  });
});
