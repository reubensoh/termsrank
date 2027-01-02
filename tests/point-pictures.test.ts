import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A made-up document and a fake database: every outside call is faked.
const state = vi.hoisted(() => ({
  doc: null as null | Record<string, unknown>,
  newer: null as null | { slug: string; effective_on: string | null; industry: string | null },
  dispute: false,
  drawn: null as null | { kind: "site" } | { kind: "point"; args: Record<string, unknown> },
}));

vi.mock("@/lib/supabase/server", () => {
  const db = {
    from: () => {
      const filters: Record<string, unknown> = {};
      let cols = "";
      const q = {
        select: (c: string) => ((cols = c), q),
        eq: (k: string, v: unknown) => ((filters[k] = v), q),
        or: () => q,
        order: () => q,
        limit: () => q,
        maybeSingle: async () => {
          if ("replaces" in filters) return { data: state.newer };
          if (cols === "dispute_hold") return { data: { dispute_hold: state.dispute } };
          return { data: state.doc ? structuredClone(state.doc) : null };
        },
      };
      return q;
    },
  };
  return { publicClient: () => db, serverClient: () => db };
});
vi.mock("@/lib/card", () => ({
  siteCard: () => ((state.drawn = { kind: "site" }), new Response("site")),
  pointCard: (args: Record<string, unknown>) => ((state.drawn = { kind: "point", args }), new Response("point")),
}));

const { GET } = await import("@/app/d/[slug]/point/[n]/card/route");
const { sharedPoint } = await import("@/lib/point-share");

const quote = (text: string) => ({ text, section: "Your data" });
const doc = (over: Record<string, unknown> = {}) => ({
  id: "doc-1",
  slug: "made-up-shop-terms",
  company: "Made Up Shop",
  title: "Terms of Service",
  url: "https://shop.test/terms",
  doc_type: "terms",
  industry: "Shopping",
  status: "done",
  awaiting_check: false,
  read_at: "2026-12-30T10:00:00Z",
  effective_on: null,
  checked_at: null,
  kind: "main",
  points: [
    { n: 1, label: "C", finding: "Does not train AI.", quotes: [quote("We do not train models on your data.")] },
    { n: 2, label: "X", finding: "Nothing found.", quotes: [] },
    { n: 3, label: "U", finding: "Readings differ.", quotes: [quote("We may share data.")] },
    { n: 4, label: "R", finding: "Long quote only.", quotes: [quote(Array(81).fill("word").join(" "))] },
  ],
  ...over,
});

const card = async (n: string, slug = "made-up-shop-terms") => {
  state.drawn = null;
  await GET(new Request(`https://x.test/d/${slug}/point/${n}/card`), { params: Promise.resolve({ slug, n }) } as never);
  return state.drawn;
};

beforeEach(() => {
  state.doc = doc();
  state.newer = null;
  state.dispute = false;
});

describe("point pictures (the PO, 2 Jan 2027)", () => {
  it("draws the company, the question, our answer and the document's own words, with no check line when unchecked", async () => {
    expect(await card("1")).toEqual({
      kind: "point",
      args: {
        company: "Made Up Shop",
        kind: "Terms of Service",
        question: "Do they train AI on your data?",
        answer: "In your favour",
        quote: "We do not train models on your data.",
        check: null,
      },
    });
  });

  it("carries the check line once a person has checked the reading", async () => {
    state.doc = doc({ checked_at: "2026-12-31T02:00:00Z" });
    expect(await card("1")).toMatchObject({ args: { check: "Checked by us on 31 December 2026." } });
  });

  it("gives the site's own picture for a point not found, not steady, or quoted beyond the limit, or no such point", async () => {
    for (const n of ["2", "3", "4", "9", "0", "x"]) expect(await card(n), n).toEqual({ kind: "site" });
  });

  it("gives the site's own picture for Gambling, Adult, held, unfinished, waiting, upcoming, replaced or disputed readings", async () => {
    for (const over of [{ industry: "Gambling" }, { industry: "Adult" }, { industry: "Held" }, { status: "reading" }, { awaiting_check: true }, { effective_on: "2999-01-01" }]) {
      state.doc = doc(over);
      expect(await card("1"), JSON.stringify(over)).toEqual({ kind: "site" });
    }
    state.doc = doc();
    state.newer = { slug: "made-up-shop-terms-2027", effective_on: "2027-01-01", industry: "Shopping" };
    expect(await card("1")).toEqual({ kind: "site" });
    state.newer = null;
    state.dispute = true;
    expect(await card("1")).toEqual({ kind: "site" });
  });

  it("names each picture by its label, quote, check and reading, so a change is a new picture", async () => {
    const key = async (over: Record<string, unknown>) => ((state.doc = doc(over)), (await sharedPoint("made-up-shop-terms", 1))!.key);
    const first = await key({});
    expect(first).toMatch(/^[0-9a-f]{12}$/);
    expect(await key({})).toBe(first);
    const points = doc().points;
    expect(await key({ points: [{ ...points[0], label: "CC" }] })).not.toBe(first);
    expect(await key({ points: [{ ...points[0], quotes: [quote("We never train models.")] }] })).not.toBe(first);
    expect(await key({ checked_at: "2026-12-31T02:00:00Z" })).not.toBe(first);
    expect(await key({ read_at: "2027-01-02T10:00:00Z" })).not.toBe(first);
  });

  it("puts no AI words on the picture, as on the reading's own card", () => {
    const src = readFileSync("lib/card.tsx", "utf8");
    const point = src.slice(src.indexOf("export const pointCard"));
    expect(point).not.toMatch(/READING_AI|NOT_CHECKED|AI\./);
  });

  it("has a page that says AI made the reading, sends a point with no picture to the whole reading, and is linked from each point", () => {
    const page = readFileSync("app/d/[slug]/point/[n]/page.tsx", "utf8");
    expect(page).toContain('<p className="dates ai-line">{madeBy(doc.checked_at)}</p>');
    expect(page).toContain("if (!s.point) redirect(`/d/${slug}`);");
    expect(page).toContain("url: `/d/${doc.slug}/point/${s.point.n}/card?v=${s.key}`");
    const reading = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(reading).toContain("const pointLinks = !hidden && !signedInOnly && !doc.awaiting_check && !upcoming && !replaced;");
    expect(reading).toContain('{pointLinks && p.label !== "X" && p.label !== "U" && p.quotes.length > 0 && (');
  });
});
