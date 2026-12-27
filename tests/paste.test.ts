import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up text and .test hosts only. Nothing is fetched and no model is called.
class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}
const state = vi.hoisted(() => ({
  on: true,
  viewer: null as null | { id: string; isAdmin: boolean; email?: string },
  doc: null as null | Record<string, unknown>,
  claim: true,
  newer: null as null | { slug: string },
  all: [] as { id: string; doc_type: string; replaces: string | null }[],
  answer: "ok",
  rpcs: [] as [string, Record<string, unknown>][],
  updates: [] as { value: Record<string, unknown>; where: unknown[][] }[],
  jobs: [] as (() => unknown)[],
  runs: [] as unknown[][],
  fail: null as null | Error,
  held: null as null | string,
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Redirect(to); } }));
vi.mock("next/server", () => ({ after: (f: () => unknown) => state.jobs.push(f) }));
const notice = vi.hoisted(() => vi.fn());
vi.mock("@/lib/live-email", () => ({ noticeIfLive: notice }));
vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => state.on, READINGS_OFF: "off" }));
vi.mock("@/lib/replacement-of", () => ({ replacementOf: async () => state.newer }));
vi.mock("@/lib/run-reading", () => ({
  runReading: async (...a: unknown[]) => {
    state.runs.push(a);
    if (state.fail) throw state.fail;
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpcs.push([fn, args]);
      return { data: state.answer, error: null };
    },
    from: (table: string) => ({
      select: () => ({
        then: (ok: (v: unknown) => void) => ok({ data: state.all }),
        eq: () => ({ maybeSingle: async () => ({ data: table === "document_texts" ? (state.held ? { body: state.held } : null) : state.doc }) }),
      }),
      update: (value: Record<string, unknown>) => {
        const entry = { value, where: [] as unknown[][] };
        state.updates.push(entry);
        const q = {
          eq: (...a: unknown[]) => (entry.where.push(a), q),
          select: () => ({
            maybeSingle: async () => ({ data: state.claim ? { id: "doc-1" } : null }),
            then: (ok: (v: unknown) => void) => ok({ data: state.claim ? [{ id: "doc-1" }] : [], error: null }),
          }),
          then: (ok: (v: unknown) => void) => ok({ error: null }),
        };
        return q;
      },
    }),
  }),
}));
const { pasteOwn, publishDoc, readAgain, setFacts } = await import("@/app/actions");

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: "doc-1", ...fields })) f.set(k, v);
  return f;
};
const landing = async (p: Promise<unknown>) => p.then(() => "none", (e) => { if (e instanceof Redirect) return e.to; throw e; });
const failed = { id: "doc-1", slug: "shop", url: "https://shop.test/terms", status: "failed", created_by: "tester", site_refused: false, paste_count: 0 };

beforeEach(() => Object.assign(state, { on: true, viewer: { id: "tester", isAdmin: false, email: "tester@example.test" }, doc: { ...failed }, claim: true, newer: null, all: [], answer: "ok", rpcs: [], updates: [], jobs: [], runs: [], fail: null, held: null }));

const { memberKey } = await import("@/lib/member-key");

describe("a Gambling or Adult page (the security audit)", () => {
  it("is not pasted by someone who has not ticked 18 or over", async () => {
    state.doc = { ...failed, industry: "Gambling" };
    state.viewer = { id: "tester", isAdmin: false, email: "tester@example.test", over18: false } as never;
    expect(await landing(pasteOwn(form({ text: words(400) })))).toBe("/d/shop");
    expect(state.rpcs).toEqual([]);
    expect(state.jobs).toEqual([]);
  });

  it("is pasted by someone who has", async () => {
    state.doc = { ...failed, industry: "Adult" };
    state.viewer = { id: "tester", isAdmin: false, email: "tester@example.test", over18: true } as never;
    await landing(pasteOwn(form({ text: words(400) })));
    expect(state.rpcs.map(([fn]) => fn)).toContain("start_paste");
  });
});

describe("a tester pasting the text of their own failed link", () => {
  it("hides the reading before it starts, then reads the pasted text", async () => {
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/d/shop");
    expect(state.rpcs).toEqual([["start_paste", { p_document_id: "doc-1", p_viewer: "tester", p_limit: 3, p_tries: 3, p_key: memberKey("tester@example.test") }]]);
    expect(state.runs).toEqual([]);
    await state.jobs[0]();
    expect(state.runs).toEqual([["doc-1", "https://shop.test/terms", words(250), { awaiting: true }]]);
  });

  it("works for a site that refused our reader", async () => {
    state.doc = { ...failed, site_refused: true };
    await landing(pasteOwn(form({ text: words(250) })));
    expect(state.jobs).toHaveLength(1);
  });

  it("lets anyone signed in paste a page whose site blocks our reader (22 Dec 2026)", async () => {
    state.doc = { ...failed, created_by: "other", site_refused: true };
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/d/shop");
    expect(state.rpcs).toEqual([["start_paste", { p_document_id: "doc-1", p_viewer: "tester", p_limit: 3, p_tries: 3, p_key: memberKey("tester@example.test") }]]);
    expect(state.jobs).toHaveLength(1);
  });

  it.each([
    ["someone else added the link", { created_by: "other" }, "/"],
    ["the document is left out until the lawyer answers", { url: "https://telegram.org/tos" }, "/d/shop?problem=closed"],
    // The PO, 23 Dec 2026: a site that reserves its text from machine reading is never pasted.
    ["its site reserves its text, as the reading found", { created_by: "other", site_refused: true, error: "This site reserves its text from machine reading." }, "/d/shop?problem=closed"],
    ["its site reserves its text, as the last check found", { site_refused: true, refusal_reason: "tdm" }, "/d/shop?problem=closed"],
  ])("is refused when %s", async (_why, change, to) => {
    state.doc = { ...failed, ...change };
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe(to);
    expect(state.rpcs).toEqual([]);
    expect(state.jobs).toEqual([]);
  });

  it("is refused signed out, with readings off, or with too little or too much text", async () => {
    expect(await landing(pasteOwn(form({ text: words(10) })))).toBe("/d/shop?problem=short");
    expect(await landing(pasteOwn(form({ text: words(80_000) })))).toBe("/d/shop?problem=long");
    state.on = false;
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/?problem=off");
    state.viewer = null;
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/sign-in?problem=needed");
    expect(state.rpcs).toEqual([]);
  });

  it("reads nothing when the database says no: already claimed, out of tries, or free readings used", async () => {
    for (const answer of ["closed", "limit"]) {
      state.answer = answer;
      expect(await landing(pasteOwn(form({ text: words(250) })))).toBe(`/d/shop?problem=${answer}`);
    }
    expect(state.jobs).toEqual([]);
  });
});

describe("the admin controls", () => {
  it("turn away anyone who is not an admin", async () => {
    for (const act of [publishDoc, readAgain, setFacts]) expect(await landing(act(form({})))).toBe("/");
    expect(state.updates).toEqual([]);
    expect(state.jobs).toEqual([]);
  });

  it("publish a finished reading only", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    expect(await landing(publishDoc(form({ read_at: "T1" })))).toBe("/admin");
    expect(state.updates[0]).toEqual({ value: { awaiting_check: false }, where: [["id", "doc-1"], ["status", "done"], ["read_at", "T1"]] });
    // The adder may have asked for an email when it goes live (23 Dec 2026).
    expect(state.jobs).toHaveLength(1);
    notice.mockClear();
    await state.jobs[0]();
    expect(notice).toHaveBeenCalledTimes(1);
    state.claim = false;
    expect(await landing(publishDoc(form({ read_at: "T1" })))).toBe("/admin?problem=changed");
    expect(state.jobs).toHaveLength(1);
  });

  it("publish a pasted reading of a site that refused our reader like any other (22 Dec 2026)", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done", site_refused: true };
    expect(await landing(publishDoc(form({ read_at: "T1" })))).toBe("/admin");
    expect(state.updates[0]).toEqual({ value: { awaiting_check: false }, where: [["id", "doc-1"], ["status", "done"], ["read_at", "T1"]] });
  });

  it("read a finished page again without taking it down, and note a failure beside it", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done" };
    state.fail = new Error("boom");
    await landing(readAgain(form({})));
    await state.jobs[0]();
    expect(state.runs[0]).toEqual(["doc-1", "https://shop.test/terms", undefined, { again: true }]);
    expect(state.updates.map((u) => u.value)).toEqual([{ reading_started_at: expect.any(String) }, { error: "Read again failed. Try again later." }]);
  });

  it("never start a reading again while one is under way, so a second press costs nothing (21 Dec 2026)", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done", reading_started_at: new Date().toISOString() };
    expect(await landing(readAgain(form({})))).toBe("/admin?problem=busy");
    expect(state.jobs).toEqual([]);
    state.doc = { ...failed, status: "done", reading_started_at: "2026-01-01T00:00:00Z" };
    expect(await landing(readAgain(form({})))).toBe("/admin?queued=1");
  });

  it("read pasted text again from the text we hold, never from the page that refused us", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done", paste_count: 1, awaiting_check: true };
    state.held = words(250);
    await landing(readAgain(form({})));
    await state.jobs[0]();
    expect(state.runs[0]).toEqual(["doc-1", "https://shop.test/terms", words(250), { again: true }]);
  });

  it("never read Telegram again, from its page or from pasted text", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done", url: "https://telegram.org/tos" };
    expect(await landing(readAgain(form({})))).toBe("/admin?problem=left-out");
    expect(state.jobs).toEqual([]);
  });

  it("never read an old version again once a newer one is in force: its page now holds the new text", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done" };
    state.newer = { slug: "shop-2027" };
    expect(await landing(readAgain(form({})))).toBe("/admin?problem=replaced");
    expect(state.jobs).toEqual([]);
  });

  it("point a document at the version it replaces, of the same kind and never in a circle", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.all = [
      { id: "doc-1", doc_type: "terms", replaces: null },
      { id: "old", doc_type: "terms", replaces: null },
      { id: "privacy", doc_type: "privacy", replaces: null },
      { id: "next", doc_type: "terms", replaces: "doc-1" },
    ];
    for (const replaces of ["privacy", "next", "doc-1", "gone"]) expect(await landing(setFacts(form({ replaces }))), replaces).toBe("/admin?problem=replaces");
    expect(state.updates).toEqual([]);
    for (const replaces of ["old", ""]) expect(await landing(setFacts(form({ replaces })))).toBe("/admin");
    expect(state.updates.map((u) => u.value)).toEqual([{ replaces: "old" }, { replaces: null }]);
  });

  it("let an admin set a document's region, tidied and at most 40 characters, or clear it, and keep it from the AI (21 Dec 2026)", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    for (const applies_to of ["  Singapore  ", "United   States", "", "x".repeat(50)]) expect(await landing(setFacts(form({ applies_to })))).toBe("/admin");
    const person = { region_by: "person", region_flag: null, region_suggested: null, region_quote: null };
    expect(state.updates.map((u) => u.value)).toEqual([
      { applies_to: "Singapore", ...person },
      { applies_to: "United States", ...person },
      { applies_to: null, ...person },
      { applies_to: "x".repeat(40), ...person },
    ]);
  });

  it("never start a second reading while one is running", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    for (const status of ["reading", "queued"]) {
      state.doc = { ...failed, status };
      expect(await landing(readAgain(form({})))).toBe("/admin?problem=busy");
    }
    expect(state.jobs).toEqual([]);
  });

  it("rename a company, never to an empty name", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    expect(await landing(setFacts(form({ company: "  " } as never)))).toBe("/admin?problem=name");
    expect(state.updates).toEqual([]);
    expect(await landing(setFacts(form({ company: " Shop Ltd " } as never)))).toBe("/admin");
    expect(state.updates.map((u) => u.value)).toEqual([{ company: "Shop Ltd" }]);
  });

  it("accept the AI's held parent in one click, keeping its quote; a changed name or Reject keeps none (21 Dec 2026)", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    const quote = "The Service is provided to you by Alpha Group Ltd.";
    state.doc = { ...failed, parent_suggested: "Alpha Group", parent_quote: quote, parent_kind: "provides", region_suggested: "Testland", region_quote: "These terms are for people in Testland." };
    const reject = (f: Record<string, string>) => form({ ...f, reject: "1" });
    for (const f of [form({ parent: "alpha group" }), form({ parent: "Beta" }), reject({ parent: "Alpha Group" }), form({ applies_to: "Testland" }), reject({ applies_to: "Testland" })])
      expect(await landing(setFacts(f))).toBe("/admin");
    const person = { parent_by: "person", parent_flag: null, parent_suggested: null };
    const region = { region_by: "person", region_flag: null, region_suggested: null };
    expect(state.updates.map((u) => u.value)).toEqual([
      { parent: "alpha group", ...person, parent_quote: quote, parent_kind: "provides" },
      { parent: "Beta", ...person, parent_quote: null, parent_kind: null },
      { parent: null, ...person, parent_quote: null, parent_kind: null },
      { applies_to: "Testland", ...region, region_quote: "These terms are for people in Testland." },
      { applies_to: null, ...region, region_quote: null },
    ]);
    // A held quote that calls it the parent company keeps no kind, so it shows "Parent company: Alpha Group".
    const parentCo = "All marks belong to Shop Ltd or its parent company, Alpha Group Ltd.";
    state.updates = [];
    state.doc = { ...state.doc, parent_quote: parentCo, parent_kind: "provides" };
    expect(await landing(setFacts(form({ parent: "Alpha Group" })))).toBe("/admin");
    expect(state.updates.map((u) => u.value)).toEqual([{ parent: "Alpha Group", ...person, parent_quote: parentCo, parent_kind: null }]);
  });

  it("save a parent or a real date, change only the one sent, and clear it when left empty; a person's parent is theirs", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    for (const f of [{ parent: " Alpha " }, { effective_on: "2027-01-01" }, { parent: "" }, { effective_on: "" }]) expect(await landing(setFacts(form(f as never)))).toBe("/admin");
    expect(await landing(setFacts(form({ effective_on: "2027-02-30" })))).toBe("/admin?problem=date");
    expect(state.updates.map((u) => u.value)).toEqual([
      { parent: "Alpha", parent_by: "person", parent_flag: null, parent_suggested: null, parent_quote: null, parent_kind: null },
      { effective_on: "2027-01-01" },
      { parent: null, parent_by: "person", parent_flag: null, parent_suggested: null, parent_quote: null, parent_kind: null },
      { effective_on: null },
    ]);
  });
});
