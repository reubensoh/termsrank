import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up documents only.
const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], doc: null as null | Record<string, unknown>, cards: [] as ([string] | [string, unknown])[], asked: 0, newer: null as null | { slug: string; effective_on: string | null } }));
vi.mock("@/lib/card", () => ({
  docCard: (d: unknown) => (state.cards.push(["doc", d]), new Response("doc")),
  siteCard: () => (state.cards.push(["site"]), new Response("site")),
}));
vi.mock("@/lib/replacement-of", () => ({ replacementOf: async () => state.newer }));
// The card's place comes from the league, as a signed-out visitor sees it (28 Dec 2026).
vi.mock("@/lib/league", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/league")>()), queryLeague: async () => ({ data: state.rows }) }));
vi.mock("@/lib/supabase/server", () => ({
  publicClient: () => {
    state.asked++;
    return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.doc }) }) }) }) };
  },
  visitorClient: () => {
    throw new Error("a card must never act as the person asking");
  },
  serverClient: () => {
    throw new Error("a card must never skip the database rules");
  },
}));
const { shareOf } = await import("@/lib/share");
const { siteUrl } = await import("@/lib/site-url");
const { GET } = await import("@/app/d/[slug]/card/route");
const copy = await import("@/lib/copy");

const doc = {
  slug: "shop-terms-ab12",
  company: "Shop & Co",
  title: "Terms of Service",
  status: "done",
  industry: "Shopping",
  awaiting_check: false,
  doc_type: "terms",
  read_at: "2026-12-14T09:00:00Z",
  effective_on: null as string | null,
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "N" })),
};
const card = async (d: Record<string, unknown> | null) => {
  state.doc = d;
  await GET(new Request("https://site.test/d/x/card"), { params: Promise.resolve({ slug: "x" }) } as never);
  return state.cards.at(-1)!;
};
beforeEach(() => Object.assign(state, { rows: [], doc: null, cards: [], asked: 0 }));

describe("what a shared link shows", () => {
  it("gives the place in its own table, as on its page, and none to a document with no place (28 Dec 2026)", async () => {
    const row = (id: string, company: string, label: string) => ({ ...doc, id, slug: `${id}-terms`, url: `https://${id}.test/terms`, company, replaces: null, service_kind: null, parent: null, applies_to: null, clarity_measures: null, prompt_version: null, kind: "main", points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label })) });
    state.rows = [row("a", "Alpha", "C"), row("b", "Beta", "N")];
    expect((await card({ ...doc, id: "b", service_kind: null }))[1]).toMatchObject({ place: expect.stringMatching(/^Ranked 2nd of 2 consumer terms of service on \d{1,2} [A-Z][a-z]+ \d{4}\.$/) });
    // None for a version not yet in force (28 Dec 2026).
    expect((await card({ ...doc, id: "b", service_kind: null, effective_on: "2999-01-01" }))[1]).toMatchObject({ place: null });
    expect((await card({ ...doc, id: "z", service_kind: null }))[1]).toMatchObject({ place: null });
  });

  it("is the name, the score and the day we read it", async () => {
    // Moved pin (29 Dec 2026): the card names the document by its own title.
    expect(await card(doc)).toEqual(["doc", { company: "Shop & Co", kind: "Terms of Service", value: "35.0", readOn: "Read on 14 December 2026", from: null, check: null, place: null }]);
  });

  // The voice sweep, signed 27 Dec 2026: "us", and no check-sounding line at all on an unchecked card.
  it("says we checked its findings, and when, only while the check stands (21 Dec 2026)", async () => {
    expect((await card({ ...doc, checked_at: "2026-12-21T13:00:00Z" }))[1]).toMatchObject({ check: "Checked by us on 21 December 2026." });
    expect((await card({ ...doc, checked_at: null }))[1]).toMatchObject({ check: null });
  });

  it("says when a later version starts", async () => {
    expect((await card({ ...doc, effective_on: "2999-01-01" }))[1]).toMatchObject({ from: "From 1 January 2999" });
  });

  it("says when a newer version has replaced it", async () => {
    state.newer = { slug: "new", effective_on: "2027-01-01" };
    expect((await card(doc))[1]).toMatchObject({ from: "Replaced on 1 January 2027" });
    state.newer = { slug: "new", effective_on: null };
    expect((await card(doc))[1]).toMatchObject({ from: "Replaced" });
    state.newer = null;
  });

  it.each([
    ["is not there", null],
    ["is Held", { ...doc, industry: "Held" }],
    ["waits for an admin", { ...doc, awaiting_check: true }],
    ["failed", { ...doc, status: "failed" }],
    ["is still being read", { ...doc, status: "reading", read_at: null }],
  ])("is the site's own card when the document %s", async (_why, d) => {
    expect(await card(d)).toEqual(["site"]);
    expect(shareOf(d as never)).toBeNull();
  });

  it("gets a new picture when the score or the reading changes", () => {
    const first = shareOf(doc)!.card;
    expect(shareOf({ ...doc, points: doc.points.map((p) => ({ ...p, label: "C" })) })!.card).not.toBe(first);
    expect(shareOf({ ...doc, read_at: "2027-01-02T00:00:00Z" })!.card).not.toBe(first);
  });
});

describe("the share links", () => {
  it("carry the page's whole address, safely encoded", () => {
    const s = shareOf(doc)!;
    expect(new URL(s.linkedin).searchParams.get("url")).toBe(s.url);
    expect(Object.fromEntries(new URL(s.x).searchParams)).toEqual({ text: "Shop & Co Terms of Service: 35.0 out of 100.", url: s.url });
  });

  it("use the production domain when live, and the preview's own address elsewhere", () => {
    const env = { VERCEL_PROJECT_PRODUCTION_URL: "live.test", VERCEL_URL: "preview.test" };
    expect(siteUrl({ ...env, VERCEL_ENV: "production" })).toBe("https://live.test");
    expect(siteUrl({ ...env, VERCEL_ENV: "preview" })).toBe("https://preview.test");
    expect(siteUrl({})).toBe("http://localhost:3000");
  });

  it("use words of ten at most, with no dashes and none of the barred ones", () => {
    const lines = [...Object.values(copy.SHARE), copy.shareDescription("50.0"), copy.shareText("Shop", "50.0")];
    for (const s of lines.flatMap((l) => l.split(/(?<=\.)\s/))) {
      expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(10);
      expect(s).not.toMatch(/[–—]|\b(worst|bad|dangerous|avoid|unsafe|safe|trust|badge|seal|certified|approved|verified)\b/i);
    }
  });
});
