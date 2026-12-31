import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HIDDEN_INDUSTRIES, PERSON_ONLY, SIGNED_IN_INDUSTRIES } from "@/lib/industries";
import { textHash } from "@/lib/repeats";
import { MODEL, PROMPT_VERSION } from "@/lib/versions";

// Made up readings only. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({
  before: null as null | string,
  answer: "Other",
  publicBody: false,
  raised: false,
  fail: false,
  limit: false,
  refuse: false,
  home: false,
  saveFails: false,
  drawFails: false,
  sequence: [] as { n: number; label: string; finding: string; quotes: { text: string; section: string }[] }[][],
  readCalls: 0,
  failAfter: null as null | number,
  published: [] as Record<string, unknown>[],
  calls: [] as { table: string; op: string; value?: unknown }[],
  sameText: null as null | { id: string; slug: string },
  moved: null as null | { id: string; slug: string },
  page: {} as Record<string, unknown>,
  industryBy: null as null | string,
  kindBy: null as null | string,
}));
vi.mock("@/lib/repeats", async (real) => ({
  ...(await real<typeof import("@/lib/repeats")>()),
  findSameText: async () => state.sameText,
  findByAddress: async () => state.moved,
}));

const { SiteRefused, HomePage } = vi.hoisted(() => ({
  SiteRefused: class SiteRefused extends Error {},
  HomePage: class HomePage extends Error {
    found = { terms: "https://shop.test/terms", privacy: null };
  },
}));
const follow = vi.hoisted(() => ({ calls: [] as unknown[][], result: true }));
vi.mock("@/lib/follow-links", () => ({
  followLinks: async (...args: unknown[]) => {
    follow.calls.push(args);
    return follow.result;
  },
}));
// Whether the site links to the page (the PO, 27 Dec 2026). No site is fetched.
const links = vi.hoisted(() => ({ yes: true, asked: [] as string[] }));
vi.mock("@/lib/site-links", () => ({
  siteLinksTo: async (url: string) => (links.asked.push(url), links.yes),
}));
// The small call that finds the facts and the kind (27 Dec 2026). No model is called.
const facts = vi.hoisted(() => ({ kind: "main", fails: false, given: [] as unknown[] }));
vi.mock("@/lib/region", async (real) => ({
  ...(await real<typeof import("@/lib/region")>()),
  askFacts: async () => {
    if (facts.fails) throw new Error("the model did not answer");
    return { kind: facts.kind, kind_quote: "pasted text" };
  },
}));
vi.mock("@/lib/find-facts", () => ({
  findFacts: async (_id: string, _url: string, _text: string, opts: { answer?: unknown } = {}) => void facts.given.push(opts.answer),
}));
vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => true, READINGS_OFF: "off" }));
vi.mock("@/lib/fetch-doc", () => ({ fetchDocument: async () => {
    if (state.refuse) throw new SiteRefused("The site refused our reader.");
    if (state.home) throw new HomePage("That page is not a terms or privacy page.");
    return state.page;
  }, countWords: () => 1000, Refused: class extends Error {}, SiteRefused, HomePage }));
vi.mock("@/lib/reading", () => ({
  readDocument: async (_text: string, _url: string, _version: string, _model: string, opts: { cacheText?: boolean }) => {
    state.readCalls++;
    if (!opts?.cacheText) throw new Error("a live reading caches the text");
    if (state.limit) {
      const { APIError } = await import("@anthropic-ai/sdk");
      throw new APIError(400, { type: "error", error: { type: "invalid_request_error", message: "You have reached your specified API usage limits." } }, "usage limits", new Headers());
    }
    if (state.fail || (state.failAfter !== null && state.readCalls > state.failAfter)) throw new Error("the model did not answer");
    return {
      company: "Sample",
      title: "Terms",
      doc_type: "terms",
      service_kind: "consumer",
      industry: state.answer,
      public_body: state.publicBody,
      own_date: null,
      effective_on: "2027-01-01",
      clarity: 50,
      other_docs: [],
      recourse: { beyondService: false, bindsOthers: state.raised, reachOther: "silent", injuryDeath: "silent", limits: [], quotes: [] },
      raised: state.raised,
      points: state.sequence.length ? state.sequence.shift()! : [6, 7].map((n) => ({ n, label: "R", finding: "", quotes: [] })),
      said: [{ n: 6, label: "R" }],
      dropped: [{ n: 7, label: "C", text: "Words the AI made up.", section: "" }],
      usage: { input_tokens: 0, output_tokens: 0 },
    };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({
    rpc: async (fn: string, args: unknown) => {
      state.calls.push({ table: fn, op: "rpc", value: args });
      return { error: state.saveFails ? { message: "statement timeout" } : null };
    },
    from: (table: string) => ({
      select: () => {
        const q = {
          eq: () => q,
          maybeSingle: async () => ({ data: table === "documents" ? { industry: state.before, industry_by: state.industryBy, kind_by: state.kindBy } : null }),
          then: (ok: (v: unknown) => void) => ok({ data: state.published }),
        };
        return q;
      },
      update: (value: Record<string, unknown>) => ({
        eq: async () => {
          state.calls.push({ table, op: "update", value });
          return { error: null };
        },
      }),
      upsert: async (value: unknown) => {
        state.calls.push({ table, op: "upsert", value });
        return { error: null };
      },
      delete: () => ({
        eq: async () => {
          state.calls.push({ table, op: "delete" });
          return { error: null };
        },
      }),
      insert: async (value: unknown) => {
        state.calls.push({ table, op: "insert", value });
        return { error: table === "reading_draws" && state.drawFails ? { message: "statement timeout" } : null };
      },
    }),
  }),
}));

const { runReading } = await import("@/lib/run-reading");
type Save = { p_doc: Record<string, unknown>; p_points: { n: number; raised_by_rule: boolean }[] };
const saves = () => state.calls.filter((c) => c.op === "rpc" && c.table === "save_reading").map((c) => c.value as Save);
const saved = () => saves()[0].p_doc;
const allUpdates = () => state.calls.filter((c) => c.table === "documents" && c.op === "update").map((c) => c.value as Record<string, unknown>);
// Every update but the last, which clears the admin page's "Reading now" mark (tested on its own below).
const updates = () => allUpdates().filter((u) => !("reading_started_at" in u));
const read = () => runReading("doc-1", "https://shop.test/terms", "pasted text");

beforeEach(() => {
  Object.assign(follow, { calls: [], result: true });
  Object.assign(facts, { kind: "main", fails: false, given: [] });
  Object.assign(state, { before: null, answer: "Other", publicBody: false, raised: false, fail: false, limit: false, refuse: false, home: false, saveFails: false, drawFails: false, sequence: [], readCalls: 0, failAfter: null, published: [], calls: [], sameText: null, moved: null, page: {}, kindBy: null, industryBy: null });
});

describe("saving a reading", () => {
  it("writes the document and its points in one call, and nothing else touches the points", async () => {
    await read();
    expect(saves()).toHaveLength(1);
    expect(state.calls.filter((c) => c.table === "points")).toEqual([]);
    expect((saves()[0] as unknown as { p_body: string }).p_body).toBe("pasted text");
    expect(state.calls.filter((c) => c.table === "document_texts")).toEqual([]);
    expect(saved()).toMatchObject({ company: "Sample", effective_on: "2027-01-01", industry: "Other", prompt_version: expect.any(String) });
  });
});

describe("the admin page's reading mark", () => {
  it("is cleared when a reading ends, whether it worked, failed, or was a reading again that failed (21 Dec 2026)", async () => {
    await read();
    expect(allUpdates().at(-1)).toEqual({ reading_started_at: null });
    state.calls = [];
    state.fail = true;
    await read();
    expect(allUpdates().at(-1)).toEqual({ reading_started_at: null });
    state.calls = [];
    await runReading("doc-1", "https://shop.test/terms", "pasted text", { again: true }).catch(() => null);
    expect(allUpdates()).toEqual([{ reading_started_at: null }]);
  });
});

describe("a reading the AI answered", () => {
  it("counts as used before it is saved, so a failed save still counts", async () => {
    state.saveFails = true;
    await runReading("doc-1", "https://shop.test/terms", "pasted text");
    expect(updates()).toContainEqual({ ai_used: true });
    expect(updates().at(-1)).toMatchObject({ status: "failed" });
  });

  // The security audit, finding 4 (27 Dec 2026): counted the moment it is sent, so tokens spent on a failure count.
  it("counts from the moment it is sent, so a reading that fails after the AI answered still counts", async () => {
    state.fail = true;
    await runReading("doc-1", "https://shop.test/terms", "pasted text");
    expect(updates().filter((u) => "ai_used" in u)).toEqual([{ ai_used: true }]);
    expect(updates().at(-1)).toMatchObject({ status: "failed" });
  });

  it("is taken back when the API itself refused the request, which is not billed", async () => {
    state.limit = true;
    await runReading("doc-1", "https://shop.test/terms", "pasted text");
    expect(updates().filter((u) => "ai_used" in u)).toEqual([{ ai_used: true }, { ai_used: false }]);
    state.limit = false;
  });
});

describe("a link a visitor added", () => {
  const live = (url: string, company: string) => ({ url, company, status: "done", awaiting_check: false, read_at: "2026-12-18" });

  // Moved pin (30 Dec 2026): the site's name is taken only when the reader found the same name, in the site's spelling.
  it("takes the name a person gave the site when the reader found the same one, and publishes", async () => {
    state.published = [live("https://www.shop.test/privacy", "Sample Ltd")];
    await runReading("doc-1", "https://legal.shop.test/terms", "pasted text", { named: true });
    expect(saved()).toMatchObject({ company: "Sample Ltd", awaiting_check: false });
  });

  // A page can say it is anyone's, and a site can hold several services: a name the site isn't published under waits,
  // so one service's name never passes to another page of the site (the PO, 30 Dec 2026).
  it("waits for a person when the site is published under other names", async () => {
    state.published = [live("https://www.shop.test/media/terms", "Shop Media Services")];
    await runReading("doc-1", "https://legal.shop.test/privacy", "pasted text", { named: true });
    expect(saved()).toMatchObject({ company: "Sample", awaiting_check: true });
  });

  it("waits for a person when nobody has published a reading from that site", async () => {
    state.published = [live("https://other.test/terms", "Other")];
    await runReading("doc-1", "https://new.test/terms", "pasted text", { named: true });
    expect(saved()).toMatchObject({ company: "Sample", awaiting_check: true });
  });

  it("publishes a site nobody has published when the name is the site's own address (22 Dec 2026)", async () => {
    await runReading("doc-1", "https://getsample.test/terms", "pasted text", { named: true });
    expect(saved()).toMatchObject({ company: "Sample", awaiting_check: false });
  });

  // The security audit, finding 2 (27 Dec 2026): a page anyone can post on a big site, such as a forum post.
  it("waits for a person when the site itself does not link to the page, even under a known name", async () => {
    state.published = [live("https://www.shop.test/privacy", "Sample Ltd")];
    links.yes = false;
    await runReading("doc-1", "https://forum.shop.test/thread/1", "pasted text", { named: true });
    expect(saved()).toMatchObject({ company: "Sample Ltd", awaiting_check: true });
    links.yes = true;
  });

  it("asks the site only for a member's link, and not for a page its home page led us to", async () => {
    links.asked = [];
    await runReading("doc-1", "https://getsample.test/terms", "pasted text", { named: true, followed: true });
    await runReading("doc-1", "https://getsample.test/terms", "pasted text");
    expect(links.asked).toEqual([]);
    await runReading("doc-1", "https://getsample.test/terms", "pasted text", { named: true });
    expect(links.asked).toHaveLength(1);
  });

  it("waits for a person on a host where anyone can publish, whoever else is published there", async () => {
    state.published = [live("https://docs.google.com/document/d/1", "Someone")];
    await runReading("doc-1", "https://docs.google.com/document/d/2", "pasted text", { named: true });
    expect(saved()).toMatchObject({ company: "Sample", awaiting_check: true });
  });

  it("leaves an admin's reading as the reader names it, published", async () => {
    await runReading("doc-1", "https://new.test/terms", "pasted text");
    expect(saved()).toMatchObject({ company: "Sample", awaiting_check: false });
  });
});

describe("reading a document again", () => {
  it.each(["Government", "Held"])("keeps %s, which only a person moves, whatever the reader says", async (industry) => {
    state.before = industry;
    state.answer = "Gambling";
    await read();
    expect(saved().industry).toBe(industry);
  });

  it.each(["Government", "Held"])("keeps %s when the reader also says public body", async (industry) => {
    state.before = industry;
    state.publicBody = true;
    await read();
    expect(saved().industry).toBe(industry);
  });

  it("takes the reader's answer over Finance, which the reader sets", async () => {
    state.before = "Finance";
    await read();
    expect(saved()).toMatchObject({ industry: "Other", industry_suggested: null });
  });

  // The PO, 31 Dec 2026 (pin moved: a reading used to take a document out of Gambling on its own). Out of Gambling or
  // Adult shows it to more people, so the reading's answer waits for a person.
  it.each(["Gambling", "Adult"])("keeps %s and saves the reader's answer as a suggestion", async (before) => {
    state.before = before;
    await read();
    expect(saved()).toMatchObject({ industry: before, industry_suggested: "Other" });
  });

  it("keeps Gambling when a public body's answer would make it Government", async () => {
    state.before = "Gambling";
    state.publicBody = true;
    await runReading("doc-1", "https://www.agency.gov.sg/terms", "pasted text");
    expect(saved()).toMatchObject({ industry: "Gambling", industry_suggested: "Government" });
  });

  it.each([
    ["Finance", "Gambling"],
    ["Gambling", "Adult"],
    ["Adult", "Gambling"],
  ])("moves %s into %s at once", async (before, answer) => {
    state.before = before;
    state.answer = answer;
    await read();
    expect(saved()).toMatchObject({ industry: answer, industry_suggested: null });
  });

  it("moves Gambling into Held at once, since Held shows to nobody", async () => {
    state.before = "Gambling";
    state.publicBody = true;
    await read();
    expect(saved()).toMatchObject({ industry: "Held", industry_suggested: null });
  });

  it("suggests nothing over an industry a person chose", async () => {
    state.before = "Gambling";
    state.industryBy = "person";
    await read();
    expect(saved()).toMatchObject({ industry: "Gambling", industry_suggested: null });
  });

  it("holds the same line in the database, under the row lock", () => {
    const sql = readFileSync("supabase/migrations/20261231010000_industry_hold.sql", "utf8");
    for (const col of ["industry_suggested text", "industry_set_by uuid", "industry_set_at timestamptz", "industry_reason text"]) {
      expect(sql).toContain(`add column if not exists ${col}`);
    }
    const industry = sql.slice(sql.indexOf("    industry = case"), sql.indexOf("    industry_suggested = case"));
    // A person's choice first, then Government and Held, then the Gambling and Adult hold.
    const order = ["when d.industry_by = 'person'", "in ('government', 'held') then d.industry", "in ('gambling', 'adult')", "not in ('gambling', 'adult', 'held') then d.industry"];
    const at = order.map((o) => industry.indexOf(o));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(sql).toContain("not in ('gambling', 'adult', 'held') then p_doc->>'industry'");
    // The same names as SIGNED_IN_INDUSTRIES and HIDDEN_INDUSTRIES.
    expect([...SIGNED_IN_INDUSTRIES.map((i) => i.toLowerCase()), ...HIDDEN_INDUSTRIES.map((i) => i.toLowerCase())]).toEqual(["gambling", "adult", "held"]);
    // The new columns stay out of the public grant.
    expect(sql).not.toMatch(/grant select/);
  });

  // 28 Dec 2026: an industry a person chose in /admin sticks, so a correction out of Government holds.
  it("keeps an industry a person chose, whatever the reader says", async () => {
    state.before = "Finance";
    state.industryBy = "person";
    state.publicBody = true;
    await runReading("doc-1", "https://www.agency.gov.sg/terms", "pasted text");
    expect(saved().industry).toBe("Finance");
  });

  it("keeps a person's choice in the database too, and records it from /admin", () => {
    const sql = readFileSync("supabase/migrations/20261228010000_industry_by.sql", "utf8");
    expect(sql).toContain("add column if not exists industry_by text");
    expect(sql.indexOf("when d.industry_by = 'person' then d.industry")).toBeLessThan(sql.indexOf("in ('government', 'held') then d.industry"));
    const actions = readFileSync("app/actions.ts", "utf8");
    const at = actions.indexOf("export async function setIndustry");
    expect(actions.slice(at, actions.indexOf("\n}\n", at))).toContain('industry_by: "person"');
  });

  it("checks the same person-only industries in the database, under the row lock", () => {
    const sql = readFileSync("supabase/migrations/20261217160000_launch.sql", "utf8");
    const list = sql.match(/in \(([^)]*)\) then d\.industry/)![1];
    expect(list.split(",").map((s) => s.trim().replace(/'/g, ""))).toEqual(PERSON_ONLY.map((i) => i.toLowerCase()));
  });
});

describe("a public body's own document", () => {
  // The PO, 28 Dec 2026: from a government web address it goes straight to Government; from anywhere else it is Held.
  it("goes to Government from a government web address", async () => {
    state.publicBody = true;
    state.answer = "Gambling";
    await runReading("doc-1", "https://www.agency.gov.sg/terms", "pasted text");
    expect(saved().industry).toBe("Government");
  });

  // An address proves where fetched text came from, never pasted text. A member's paste at a government address is
  // filed in Government but waits for an admin, who compares it with the live page before it shows (28 Dec 2026).
  it("waits for an admin when a member pasted it, even at a government address", async () => {
    state.publicBody = true;
    await runReading("doc-1", "https://www.agency.gov.sg/terms", "pasted text", { awaiting: true });
    expect(saved()).toMatchObject({ industry: "Government", awaiting_check: true });
    const actions = readFileSync("app/actions.ts", "utf8");
    const at = actions.indexOf("export async function pasteOwn");
    expect(actions.slice(at, actions.indexOf("\n}\n", at))).toContain("{ awaiting: true }");
    const sql = readFileSync("supabase/migrations/20261228010000_industry_by.sql", "utf8");
    expect(sql).toContain("awaiting_check = d.awaiting_check or coalesce((p_doc->>'awaiting_check')::boolean, false)");
  });

  it("is Held from a lookalike address", async () => {
    state.publicBody = true;
    await runReading("doc-1", "https://www.gov-sg.com/terms", "pasted text");
    expect(saved().industry).toBe("Held");
  });

  it("is Held, and the reader's industry is never stored", async () => {
    state.publicBody = true;
    state.answer = "Gambling";
    await read();
    expect(saved().industry).toBe("Held");
    for (const u of updates()) expect(u.industry).toBeUndefined();
  });
});

describe("the recourse marker", () => {
  it("is set on point 7 alone, when the rule set its label", async () => {
    state.raised = true;
    await read();
    expect(saves()[0].p_points).toHaveLength(8);
    expect(saves()[0].p_points.filter((r) => r.raised_by_rule).map((r) => r.n)).toEqual([7]);
    expect(saved().recourse).toMatchObject({ bindsOthers: true });
  });
});

describe("a re-read of a finished document", () => {
  it("keeps it on show while it is read", async () => {
    await runReading("doc-1", "https://shop.test/terms", "stored text", { again: true });
    expect(updates().some((u) => u.status === "reading")).toBe(false);
  });

  it("leaves the old reading as it was when the model fails, and says so to the caller", async () => {
    state.fail = true;
    await expect(runReading("doc-1", "https://shop.test/terms", "stored text", { again: true })).rejects.toThrow("did not answer");
    expect(saves()).toEqual([]);
    expect(updates()).toEqual([]);
  });

  it("leaves the old reading as it was when the save fails", async () => {
    state.saveFails = true;
    await expect(runReading("doc-1", "https://shop.test/terms", "stored text", { again: true })).rejects.toBeTruthy();
    // A reading again is an admin's and is never counted (27 Dec 2026). The reading itself is untouched.
    expect(updates()).toEqual([]);
    expect(state.calls.filter((c) => c.table === "points")).toEqual([]);
  });

  it("never reads a site we leave out, even from text we hold", async () => {
    await expect(runReading("doc-1", "https://left-out.test/tos", "pasted text", { again: true })).rejects.toThrow("cannot read that address");
    expect(saves()).toEqual([]);
  });

  it("still marks a first reading as failed", async () => {
    state.fail = true;
    await read();
    expect(updates().some((u) => u.status === "failed")).toBe(true);
  });
});

describe("a site that refused our reader", () => {
  it("is recorded, and no later failure of another kind clears it", async () => {
    state.refuse = true;
    await runReading("doc-1", "https://shop.test/terms");
    expect(updates().find((u) => u.status === "failed")).toMatchObject({ site_refused: true });
    Object.assign(state, { refuse: false, fail: true, calls: [] });
    await read();
    const later = updates().find((u) => u.status === "failed")!;
    expect(later).toBeTruthy();
    expect(later).not.toHaveProperty("site_refused");
  });
});

describe("clarity", () => {
  it("is measured from the text and kept with its measures, never taken from the AI", async () => {
    await read();
    expect(saved().clarity).not.toBe(50);
    const kept = updates().find((u) => "clarity_measures" in u);
    expect(kept?.clarity_measures).toMatchObject({ words: 2, sentences: 1 });
  });
});

describe("a tester's pasted text", () => {
  it("is saved as waiting for an admin, and nothing else is", async () => {
    await runReading("doc-1", "https://shop.test/terms", "pasted text", { awaiting: true });
    expect(saved().awaiting_check).toBe(true);
    state.calls = [];
    await read();
    expect(saved().awaiting_check).toBe(false);
  });
});

describe("the repeat check (21 Dec 2026)", () => {
  const rpcs = () => state.calls.filter((c) => c.op === "rpc");
  it("never reads a text we hold already: the link points to that document, unpaid and waiting for no one", async () => {
    state.sameText = { id: "held-1", slug: "shop-terms" };
    await read();
    expect(rpcs()).toEqual([]);
    expect(updates()).not.toContainEqual({ ai_used: true });
    expect(updates().at(-1)).toEqual({ status: "failed", error: null, same_as: "held-1" });
  });

  it("never reads a page that took us to an address we hold", async () => {
    state.moved = { id: "held-2", slug: "shop-terms" };
    state.page = { url: "https://www.shop.test/legal/terms/", title: "", text: "a new text", words: 1000 };
    await runReading("doc-1", "https://shop.test/go/terms");
    expect(rpcs()).toEqual([]);
    expect(updates().at(-1)).toEqual({ status: "failed", error: null, same_as: "held-2" });
  });

  it("reads a document again whatever it matches, and keeps its text's fingerprint", async () => {
    state.sameText = { id: "held-1", slug: "shop-terms" };
    await runReading("doc-1", "https://shop.test/terms", "pasted text", { again: true });
    expect(saves()).toHaveLength(1);
    expect(updates()).toContainEqual(expect.objectContaining({ text_hash: textHash("pasted text") }));
  });
});

describe("a link to a home page (22 Dec 2026)", () => {
  it("reads the site's legal pages instead, and never asks the AI about the home page", async () => {
    state.home = true;
    await runReading("doc-1", "https://shop.test/", undefined, { named: true });
    expect(follow.calls).toHaveLength(1);
    expect(follow.calls[0].slice(1, 3)).toEqual(["doc-1", { terms: "https://shop.test/terms", privacy: null }]);
    expect(saves()).toEqual([]);
    expect(updates().find((u) => u.status === "failed")).toBeUndefined();
  });

  it("never follows a found page's own links in turn, and says why it stopped", async () => {
    state.home = true;
    await runReading("doc-1", "https://shop.test/terms", undefined, { followed: true });
    expect(follow.calls).toEqual([]);
    expect(updates().find((u) => u.status === "failed")).toMatchObject({ status: "failed" });
  });

  it("fails as before when nothing could be followed", async () => {
    state.home = true;
    follow.result = false;
    await runReading("doc-1", "https://shop.test/");
    expect(updates().find((u) => u.status === "failed")).toMatchObject({ status: "failed" });
  });
});

describe("the reading log (22 Dec 2026)", () => {
  it("keeps what each reading cost, and why it was made", async () => {
    await read();
    await runReading("doc-1", "https://shop.test/terms", "pasted text", { again: true });
    await runReading("doc-1", "https://shop.test/terms", "pasted text", { again: true, changed: true });
    const logs = state.calls.filter((c) => c.table === "reading_log").map((c) => c.value);
    // Two readings each: the readings agree, so no third is made.
    const row = (why: string) => ({ document_id: "doc-1", why, input_tokens: 0, output_tokens: 0, cache_write_tokens: 0, cache_read_tokens: 0 });
    expect(logs).toEqual([row("first"), row("first"), row("again"), row("again"), row("change"), row("change")]);
  });
});

describe("every reading is kept (the PO, 25 Dec 2026)", () => {
  it("keeps each reading as its own row, a reading again included, with the dropped quotes and the text's fingerprint", async () => {
    await read();
    await runReading("doc-1", "https://shop.test/terms", "pasted text", { again: true });
    const draws = state.calls.filter((c) => c.table === "reading_draws").map((c) => c.value as Record<string, unknown>);
    expect(draws).toHaveLength(4);
    expect(draws.map((d) => [d.role, d.why])).toEqual([
      ["first", "first"],
      ["second", "first"],
      ["first", "again"],
      ["second", "again"],
    ]);
    for (const d of draws) {
      expect(d).toMatchObject({ document_id: "doc-1", model: MODEL, prompt_version: PROMPT_VERSION, said: [{ n: 6, label: "R" }] });
      expect(d.dropped).toEqual([{ n: 7, label: "C", text: "Words the AI made up.", section: "" }]);
      expect(d.text_hash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("is no failed reading when keeping it fails", async () => {
    state.drawFails = true;
    await read();
    expect(updates().find((u) => u.status === "failed")).toBeUndefined();
    expect(state.calls.filter((c) => c.table === "save_reading")).toHaveLength(1);
  });
});

describe("reading twice (the PO, 25 Dec 2026)", () => {
  const pt = (n: number, label: string, finding = "") => ({ n, label, finding, quotes: label === "X" ? [] : [{ text: `Words for ${label}.`, section: "" }] });
  const shown = () => saves()[0].p_points as unknown as { n: number; label: string; finding: string }[];

  it("reads twice, and makes no third reading when the two agree", async () => {
    await read();
    expect(state.readCalls).toBe(2);
    expect(saves()).toHaveLength(1);
  });

  it("makes a third reading where the first two differ, and shows the label two share, with that reading's finding", async () => {
    state.sequence = [[pt(2, "R", "It says the first thing.")], [pt(2, "CC", "It says the second thing.")], [pt(2, "CC", "It says the third thing.")]];
    await read();
    expect(state.readCalls).toBe(3);
    expect(shown().find((p) => p.n === 2)).toMatchObject({ label: "CC", finding: "It says the second thing." });
    const roles = state.calls.filter((c) => c.table === "reading_draws").map((c) => (c.value as { role: string }).role);
    expect(roles).toEqual(["first", "second", "third"]);
  });

  it("marks a point unsteady, with no finding or quote, when all three differ", async () => {
    state.sequence = [[pt(3, "N")], [pt(3, "R")], [pt(3, "CC")]];
    await read();
    expect(shown().find((p) => p.n === 3)).toEqual({ n: 3, label: "U", finding: "", quotes: [], raised_by_rule: false });
  });

  it("fails the whole reading when a later reading fails, and never shows one reading alone", async () => {
    state.failAfter = 1;
    await read();
    expect(state.readCalls).toBe(2);
    expect(saves()).toEqual([]);
    expect(updates().find((u) => u.status === "failed")).toMatchObject({ status: "failed" });
  });
});


describe("the spending limit (26 Dec 2026)", () => {
  it("puts a reading on the wait list, with its pasted text, instead of failing it", async () => {
    state.limit = true;
    await read();
    const listed = state.calls.find((c) => c.table === "reading_queue" && c.op === "upsert");
    expect(listed?.value).toMatchObject({ document_id: "doc-1", body: "pasted text" });
    expect(updates()).toContainEqual({ status: "queued", error: "Waiting for the spending limit to reset." });
    expect(updates().some((u) => u.status === "failed")).toBe(false);
    expect(saves()).toHaveLength(0);
  });

  it("still fails a reading for any other error", async () => {
    state.fail = true;
    await read();
    expect(state.calls.some((c) => c.table === "reading_queue")).toBe(false);
    expect(updates().at(-1)).toMatchObject({ status: "failed" });
  });

  it("leaves a reading again as it was: its old reading stays on show", async () => {
    state.limit = true;
    await expect(runReading("doc-1", "https://shop.test/terms", "pasted text", { again: true })).rejects.toThrow();
    expect(state.calls.some((c) => c.table === "reading_queue")).toBe(false);
  });
});

describe("a sub-document is saved in its own industry (28 Dec 2026)", () => {
  // The PO, 28 Dec 2026: every document is ranked when it says enough, so rules or an add-on are no longer held.
  it("saves rules or an add-on in the industry the reader gave", async () => {
    facts.kind = "add_on";
    state.answer = "AI tools";
    await read();
    expect(saved().industry).toBe("AI tools");
    expect(updates().some((u) => "held_from" in u)).toBe(false);
  });

  it("saves a main document in its industry, and asks the facts once", async () => {
    state.answer = "AI tools";
    await read();
    expect(saved().industry).toBe("AI tools");
    expect(updates().some((u) => "held_from" in u)).toBe(false);
    expect(facts.given).toEqual([{ kind: "main", kind_quote: "pasted text" }]);
  });

  it("never holds a document whose kind a person set", async () => {
    facts.kind = "add_on";
    state.kindBy = "person";
    state.answer = "AI tools";
    await read();
    expect(saved().industry).toBe("AI tools");
  });

  it("saves as before when the facts call fails, and findFacts asks again", async () => {
    facts.fails = true;
    state.answer = "AI tools";
    await read();
    expect(saved().industry).toBe("AI tools");
    expect(facts.given).toEqual([undefined]);
  });
});
