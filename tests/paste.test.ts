import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up text and .test hosts only. Nothing is fetched and no model is called.
class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}
const state = vi.hoisted(() => ({
  on: true,
  viewer: null as null | { id: string; isAdmin: boolean },
  doc: null as null | Record<string, unknown>,
  claim: true,
  updates: [] as { value: Record<string, unknown>; where: unknown[][] }[],
  jobs: [] as (() => unknown)[],
  runs: [] as unknown[][],
  fail: null as null | Error,
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Redirect(to); } }));
vi.mock("next/server", () => ({ after: (f: () => unknown) => state.jobs.push(f) }));
vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => state.on, READINGS_OFF: "off" }));
vi.mock("@/lib/run-reading", () => ({
  runReading: async (...a: unknown[]) => {
    state.runs.push(a);
    if (state.fail) throw state.fail;
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.doc }) }) }),
      update: (value: Record<string, unknown>) => {
        const entry = { value, where: [] as unknown[][] };
        state.updates.push(entry);
        const q = {
          eq: (...a: unknown[]) => (entry.where.push(a), q),
          select: () => ({ maybeSingle: async () => ({ data: state.claim ? { id: "doc-1" } : null }) }),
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

beforeEach(() => Object.assign(state, { on: true, viewer: { id: "tester", isAdmin: false }, doc: { ...failed }, claim: true, updates: [], jobs: [], runs: [], fail: null }));

describe("a tester pasting the text of their own failed link", () => {
  it("hides the reading before it starts, then reads the pasted text", async () => {
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/d/shop");
    expect(state.updates[0].value).toMatchObject({ status: "reading", awaiting_check: true, paste_count: 1 });
    expect(state.updates[0].where).toEqual(expect.arrayContaining([["status", "failed"], ["paste_count", 0]]));
    expect(state.runs).toEqual([]);
    await state.jobs[0]();
    expect(state.runs).toEqual([["doc-1", "https://shop.test/terms", words(250)]]);
  });

  it.each([
    ["the site refused our reader", { site_refused: true }, "/d/shop?problem=closed"],
    ["the document is already read", { status: "done" }, "/d/shop?problem=closed"],
    ["three tries are used", { paste_count: 3 }, "/d/shop?problem=closed"],
    ["someone else added the link", { created_by: "other" }, "/"],
  ])("is refused when %s", async (_why, change, to) => {
    state.doc = { ...failed, ...change };
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe(to);
    expect(state.updates).toEqual([]);
    expect(state.jobs).toEqual([]);
  });

  it("is refused signed out, with readings off, or with too little or too much text", async () => {
    expect(await landing(pasteOwn(form({ text: words(10) })))).toBe("/d/shop?problem=short");
    expect(await landing(pasteOwn(form({ text: words(80_000) })))).toBe("/d/shop?problem=long");
    state.on = false;
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/?problem=off");
    state.viewer = null;
    expect(await landing(pasteOwn(form({ text: words(250) })))).toBe("/sign-in?problem=needed");
    expect(state.updates).toEqual([]);
  });

  it("starts one reading from two clicks", async () => {
    state.claim = false;
    await landing(pasteOwn(form({ text: words(250) })));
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
    await landing(publishDoc(form({})));
    expect(state.updates[0]).toEqual({ value: { awaiting_check: false }, where: [["id", "doc-1"], ["status", "done"]] });
  });

  it("read a finished page again without taking it down, and note a failure beside it", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.doc = { ...failed, status: "done" };
    state.fail = new Error("boom");
    await landing(readAgain(form({})));
    await state.jobs[0]();
    expect(state.runs[0]).toEqual(["doc-1", "https://shop.test/terms", undefined, { again: true }]);
    expect(state.updates.map((u) => u.value)).toEqual([{ error: "Read again failed. Try again later." }]);
  });

  it("save a parent and a real date, and clear either when left empty", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    expect(await landing(setFacts(form({ parent: " Alpha ", effective_on: "2027-01-01" })))).toBe("/admin");
    expect(await landing(setFacts(form({ parent: "", effective_on: "" })))).toBe("/admin");
    expect(await landing(setFacts(form({ effective_on: "2027-02-30" })))).toBe("/admin?problem=date");
    expect(state.updates.map((u) => u.value)).toEqual([
      { parent: "Alpha", effective_on: "2027-01-01" },
      { parent: null, effective_on: null },
    ]);
  });
});
