import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkPaste, sentencesNeeded } from "@/lib/paste-check";

// Made up text and .test hosts only. Nothing is fetched and no model is called.
const line = (i: number) => `Made up clause number ${i} says the shop may do thing ${i}.`;
const held = Array.from({ length: 40 }, (_, i) => line(i)).join("\n");
const quotes = [line(3), "the shop may do thing 7"];

describe("checking a pasted text against the admin's own copy (22 Dec 2026)", () => {
  it("passes when the copy holds every sentence and quote, whatever the spacing, quote marks or extra menus", () => {
    const copy = `Home | Shop | Help\n${held.replace(/\n/g, "  ").replace(/may/g, "MAY")}\n© Footer text here, all made up.`;
    expect(checkPaste(held, copy, quotes)).toEqual({ sentences: 40, found: 40, quotes: 2, quotesFound: 2, pass: true });
  });

  it("allows a few sentences to differ, but no more", () => {
    const lines = held.split("\n");
    const two = lines.map((l, i) => (i < 2 ? "Something else entirely in this made up line." : l)).join("\n");
    expect(checkPaste(held, two, []).pass).toBe(true);
    const three = lines.map((l, i) => (i < 3 ? "Something else entirely in this made up line." : l)).join("\n");
    expect(checkPaste(held, three, [])).toMatchObject({ found: 37, pass: false });
    expect(sentencesNeeded(40)).toBe(38);
  });

  it("fails when a quote the reading rests on is missing, even if the rest agrees", () => {
    const copy = held.replace(line(3), "Made up clause number 3 says the shop may never do thing 3.");
    const c = checkPaste(held, `${copy}\n${line(3).slice(0, 20)}`, quotes);
    expect(c.quotesFound).toBe(1);
    expect(c.pass).toBe(false);
  });

  it("never matches part of a word", () => {
    expect(checkPaste(held, held, ["shop may do thing 1"]).quotesFound).toBe(1);
    expect(checkPaste(held, held.replace(/thing 1\b/g, "thing 19x"), ["shop may do thing 1"]).quotesFound).toBe(0);
  });
});

class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}
const state = vi.hoisted(() => ({
  viewer: null as null | { id: string; isAdmin: boolean },
  doc: null as null | Record<string, unknown>,
  held: null as null | string,
  claim: true,
  updates: [] as { value: Record<string, unknown>; where: unknown[][] }[],
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Redirect(to); } }));
const jobs = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", () => ({ after: (f: () => unknown) => jobs.push(f) }));
const notice = vi.hoisted(() => vi.fn());
vi.mock("@/lib/live-email", () => ({ noticeIfLive: notice }));
vi.mock("@/lib/run-reading", () => ({ runReading: async () => { throw new Error("never read again"); } }));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: table === "document_texts" ? (state.held ? { body: state.held } : null) : state.doc }) }),
      }),
      update: (value: Record<string, unknown>) => {
        const entry = { value, where: [] as unknown[][] };
        state.updates.push(entry);
        const q = {
          eq: (...a: unknown[]) => (entry.where.push(a), q),
          select: () => ({ then: (ok: (v: unknown) => void) => ok({ data: state.claim ? [{ id: "doc-1" }] : [], error: null }) }),
        };
        return q;
      },
    }),
  }),
}));
const { comparePasted } = await import("@/app/actions");

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: "doc-1", read_at: "T1", ...fields })) f.set(k, v);
  return f;
};
const landing = async (p: Promise<unknown>) => p.then(() => "none", (e) => { if (e instanceof Redirect) return e.to; throw e; });
const longHeld = Array.from({ length: 40 }, (_, i) => `${line(i)} It goes on with more made up words for length here.`).join("\n");
const waiting = { id: "doc-1", status: "done", awaiting_check: true, paste_count: 1, read_at: "T1", parent_quote: null, region_quote: null, kind_quote: null, points: [{ quotes: [{ text: line(5) }] }] };

beforeEach(() => Object.assign(state, { viewer: { id: "admin", isAdmin: true }, doc: { ...waiting }, held: longHeld, claim: true, updates: [] }));

describe("an admin comparing a pasted reading with the page (22 Dec 2026)", () => {
  it("publishes at once when the two texts agree, and says how well they matched", async () => {
    expect(await landing(comparePasted(form({ text: `Menu\n${longHeld}\nFooter` })))).toBe("/admin?compared=1&f=41&n=41&qf=1&qn=1");
    expect(state.updates).toEqual([{ value: { awaiting_check: false }, where: [["id", "doc-1"], ["status", "done"], ["read_at", "T1"]] }]);
    // The adder may have asked for an email when it goes live (23 Dec 2026).
    notice.mockClear();
    await Promise.all(jobs.splice(0).map((f) => f()));
    expect(notice).toHaveBeenCalledWith(expect.anything(), "doc-1");
  });

  it("publishes nothing when they do not agree, and says why beside the document", async () => {
    const other = longHeld.replace(line(5), "Made up clause number 5 says something new entirely.");
    expect(await landing(comparePasted(form({ text: other })))).toBe("/admin?compared=0&f=40&n=41&qf=0&qn=1&pid=doc-1#doc-doc-1");
    expect(state.updates).toEqual([]);
  });

  it("is for admins only, needs a real copy, and only for a pasted reading still waiting", async () => {
    state.viewer = { id: "tester", isAdmin: false };
    expect(await landing(comparePasted(form({ text: longHeld })))).toBe("/");
    state.viewer = { id: "admin", isAdmin: true };
    expect(await landing(comparePasted(form({ text: "too short" })))).toBe("/admin?problem=short&pid=doc-1#doc-doc-1");
    state.doc = { ...waiting, paste_count: 0 };
    expect(await landing(comparePasted(form({ text: longHeld })))).toBe("/admin?problem=changed&pid=doc-1#doc-doc-1");
    state.doc = { ...waiting, read_at: "T2" };
    expect(await landing(comparePasted(form({ text: longHeld })))).toBe("/admin?problem=changed&pid=doc-1#doc-doc-1");
    expect(state.updates).toEqual([]);
  });
});
