import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up pages on .test hosts. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({
  docs: [] as Record<string, unknown>[],
  bodies: {} as Record<string, string>,
  pages: {} as Record<string, string | Error>,
  replaced: new Set<string>(),
  runs: [] as unknown[][],
  admins: [] as { user_id: string }[],
  linked: true,
  asked: [] as string[],
  versions: {} as Record<string, { id: string; body: string }[]>,
  updates: [] as [string, Record<string, unknown>][],
}));
vi.mock("@/lib/site-links", () => ({ siteLinksTo: async (url: string) => (state.asked.push(url), state.linked) }));
vi.mock("@/lib/fetch-doc", () => ({
  fetchDocument: async (url: string) => {
    const p = state.pages[url];
    if (p instanceof Error || p === undefined) throw p ?? new Error("no page");
    return { url, title: "", text: p, words: 500 };
  },
}));
vi.mock("@/lib/run-reading", () => ({ runReading: async (...args: unknown[]) => void state.runs.push(args) }));
vi.mock("@/lib/replacement-of", () => ({ replacementOf: async (_db: unknown, id: string) => (state.replaced.has(id) ? { id: "newer" } : null) }));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({
    from: (table: string) => ({
      select: () => {
        let id = "";
        const q = {
          eq: (col: string, v: string) => {
            if (col === "document_id") id = v;
            return q;
          },
          maybeSingle: async () => ({ data: table === "document_texts" && state.bodies[id] ? { body: state.bodies[id] } : null }),
          then: (ok: (v: unknown) => void) =>
            ok({ data: table === "admins" ? state.admins : table === "document_versions" ? (state.versions[id] ?? []) : state.docs, error: null }),
        };
        return q;
      },
      update: (vals: Record<string, unknown>) => ({ eq: async (_col: string, id: string) => void state.updates.push([id, vals]) }),
    }),
  }),
}));

const { runChangeCheck, changedSentences, dueOn, mayCheck, CHECK_DAYS, MEANINGFUL } = await import("@/lib/change-check");

const text = (extra = "") => `These made up terms say one thing. They say a second thing here. They say a third thing too. ${extra}`;
const doc = (id: string, over: Record<string, unknown> = {}) => ({ id, url: `https://${id}.test/terms`, industry: "Shopping", paste_count: 0, site_refused: false, reading_started_at: null, ...over });
// A day on which a document is due: each is due on exactly one day of the week.
const dayFor = (id: string) => {
  for (let i = 0; i < CHECK_DAYS; i++) {
    const d = new Date(Date.UTC(2026, 11, 21 + i, 4));
    if (dueOn(id, d)) return d;
  }
  throw new Error("never due");
};

beforeEach(() => Object.assign(state, { docs: [], bodies: {}, pages: {}, replaced: new Set(), runs: [], admins: [], linked: true, asked: [], versions: {}, updates: [] }));

describe("the change check (22 Dec 2026)", () => {
  it("checks each document once a week", () => {
    const days = Array.from({ length: CHECK_DAYS }, (_, i) => new Date(Date.UTC(2026, 11, 21 + i, 4)));
    for (const id of ["a", "b", "c", "d"]) expect(days.filter((d) => dueOn(id, d))).toHaveLength(1);
  });

  it("counts sentences that changed, both ways, and ignores very short ones", () => {
    expect(changedSentences(text(), text())).toBe(0);
    expect(changedSentences(text("Updated on 5 May."), text("Updated on 6 May."))).toBeLessThan(MEANINGFUL);
    expect(changedSentences(text(), text("Copyright 2027."))).toBe(0);
    expect(changedSentences(text(), text("We may now sell your made up data to anyone."))).toBe(1);
  });

  it("never fetches a pasted document, a site that refused us, a held one, or one being read", () => {
    expect(mayCheck(doc("a"))).toBe(true);
    expect(mayCheck(doc("a", { paste_count: 1 }))).toBe(false);
    expect(mayCheck(doc("a", { site_refused: true }))).toBe(false);
    expect(mayCheck(doc("a", { industry: "Held" }))).toBe(false);
    expect(mayCheck(doc("a", { reading_started_at: new Date().toISOString() }))).toBe(false);
  });

  it("reads again only a page whose text really changed, from the text it fetched", async () => {
    state.docs = [doc("a")];
    state.bodies.a = text();
    const at = dayFor("a");
    state.pages["https://a.test/terms"] = text("Copyright 2027.");
    expect(await runChangeCheck(at)).toEqual({ due: 1, checked: 1, changed: 0, failed: 0, swappedBack: 0 });
    expect(state.runs).toEqual([]);
    const changed = text("We may now sell your made up data. You give up your made up rights. You agree to new made up fees.");
    state.pages["https://a.test/terms"] = changed;
    expect(await runChangeCheck(at)).toEqual({ due: 1, checked: 1, changed: 1, failed: 0, swappedBack: 0 });
    expect(state.runs).toEqual([["a", "https://a.test/terms", changed, { again: true, changed: true, fetched: true }]]);
  });

  // The PO, 27 Dec 2026: a changed page may now hold someone else's words.
  it("holds a member's changed page for a person when its site no longer links to it, and never asks for an admin's", async () => {
    const changed = text("We may now sell your made up data. You give up your made up rights. You agree to new made up fees.");
    state.admins = [{ user_id: "admin-1" }];
    state.docs = [doc("a", { created_by: "member-1" })];
    state.bodies.a = text();
    state.pages["https://a.test/terms"] = changed;
    state.linked = false;
    await runChangeCheck(dayFor("a"));
    expect(state.runs).toEqual([["a", "https://a.test/terms", changed, { again: true, changed: true, fetched: true, awaiting: true }]]);

    state.runs = [];
    state.linked = true;
    await runChangeCheck(dayFor("a"));
    expect(state.runs).toEqual([["a", "https://a.test/terms", changed, { again: true, changed: true, fetched: true }]]);

    // A deleted member's link keeps its key, so it is still checked.
    state.runs = [];
    state.linked = false;
    state.docs = [doc("a", { created_by: null, member_key: "k" })];
    await runChangeCheck(dayFor("a"));
    expect(state.runs[0][3]).toEqual({ again: true, changed: true, fetched: true, awaiting: true });

    state.runs = [];
    state.asked = [];
    state.docs = [doc("a", { created_by: "admin-1" })];
    await runChangeCheck(dayFor("a"));
    expect(state.asked).toEqual([]);
    expect(state.runs[0][3]).toEqual({ again: true, changed: true, fetched: true });
  });

  // 1 Jan 2027: a site can serve two texts under one date. A fetch that matches an earlier version we hold is a swap
  // back: it reads nothing, publishes nothing, and is held for a person, who keeps the live reading unless it settles.
  it("reads and publishes nothing when the page shows an earlier version again, and holds it for a person", async () => {
    const other = text("Disputes go to your own courts. There is no cap on what we owe. Your licence has economic value to us.");
    state.docs = [doc("a")];
    state.bodies.a = text();
    state.versions.a = [{ id: "v-old", body: text() }, { id: "v-other", body: other }];
    const at = dayFor("a");
    // A date or a banner on the earlier text is still that text.
    state.pages["https://a.test/terms"] = `${other} Copyright 2027.`;
    expect(await runChangeCheck(at)).toEqual({ due: 1, checked: 1, changed: 0, failed: 0, swappedBack: 1 });
    expect(state.runs).toEqual([]);
    expect(state.updates).toEqual([["a", { swap_back_at: at.toISOString(), swap_back_version: "v-other", swap_back_times: 1 }]]);

    // Seen again the next week: two in a row. A person still decides.
    state.updates = [];
    state.docs = [doc("a", { swap_back_version: "v-other", swap_back_times: 1 })];
    await runChangeCheck(at);
    expect(state.runs).toEqual([]);
    expect(state.updates[0][1]).toMatchObject({ swap_back_version: "v-other", swap_back_times: 2 });

    // The live text is back: the count goes to none, and the date and version stay as the record.
    state.updates = [];
    state.pages["https://a.test/terms"] = text();
    state.docs = [doc("a", { swap_back_version: "v-other", swap_back_times: 2 })];
    await runChangeCheck(at);
    expect(state.updates).toEqual([["a", { swap_back_times: 0 }]]);
    expect(state.runs).toEqual([]);

    // A text we have never held is still read again, as before.
    state.updates = [];
    const fresh = text("We may now sell your made up data. You give up your made up rights. You agree to new made up fees.");
    state.pages["https://a.test/terms"] = fresh;
    state.docs = [doc("a")];
    expect((await runChangeCheck(at)).changed).toBe(1);
    expect(state.runs).toEqual([["a", "https://a.test/terms", fresh, { again: true, changed: true, fetched: true }]]);
    expect(state.updates).toEqual([]);
  });

  it("leaves a document a newer version replaces, and counts a page that failed", async () => {
    state.docs = [doc("a")];
    state.bodies.a = text();
    state.replaced.add("a");
    state.pages["https://a.test/terms"] = text("We may now sell your made up data. You give up your made up rights. You agree to new made up fees.");
    expect((await runChangeCheck(dayFor("a"))).changed).toBe(0);
    state.pages["https://a.test/terms"] = new Error("refused");
    expect((await runChangeCheck(dayFor("a"))).failed).toBe(1);
    expect(state.runs).toEqual([]);
  });

  it("starts no new check once its time is used up", async () => {
    state.docs = [doc("a")];
    let t = 0;
    const result = await runChangeCheck(dayFor("a"), () => (t += 300_000));
    expect(result).toEqual({ due: 1, checked: 0, changed: 0, failed: 0, swappedBack: 0 });
  });
});

describe("the change check's address", () => {
  it("runs only for the cron's secret", async () => {
    const { GET } = await import("@/app/api/change-check/route");
    const old = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      expect((await GET(new Request("https://x.test/api/change-check", { headers: { authorization: "Bearer " } }))).status).toBe(401);
      process.env.CRON_SECRET = "made-up-secret";
      expect((await GET(new Request("https://x.test/api/change-check"))).status).toBe(401);
      expect((await GET(new Request("https://x.test/api/change-check", { headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
    } finally {
      if (old === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = old;
    }
  });
});
