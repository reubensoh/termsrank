import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A made-up document and a fake database: every outside call is faked.
const state = vi.hoisted(() => ({
  doc: null as null | Record<string, unknown>,
  newer: null as null | { slug: string; effective_on: string | null; industry: string | null },
  dispute: false,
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

const { GET } = await import("@/app/d/[slug]/reading.json/route");

const quote = (text: string) => ({ text, section: "Your data" });
const doc = (over: Record<string, unknown> = {}) => ({
  id: "doc-1",
  slug: "made-up-shop-terms",
  company: "Made Up Shop",
  title: "Terms of Service",
  url: "https://shop.test/terms",
  doc_type: "terms",
  service_kind: null,
  industry: "Shopping",
  status: "done",
  awaiting_check: false,
  read_at: "2026-12-30T10:00:00Z",
  effective_on: null,
  checked_at: null,
  kind: "main",
  model: "never-shown",
  prompt_version: "never-shown",
  points: [
    { n: 2, label: "N", finding: "Keeps data as long as needed.", quotes: [quote("We keep data as long as necessary.")] },
    { n: 1, label: "C", finding: "Does not train AI.", quotes: [quote("We do not train models on your data.")] },
  ],
  ...over,
});

const get = async (slug = "made-up-shop-terms") => {
  const res = await GET(new Request(`https://x.test/d/${slug}/reading.json`), { params: Promise.resolve({ slug }) } as never);
  return { status: res.status, body: await res.json(), cors: res.headers.get("access-control-allow-origin") };
};

beforeEach(() => {
  state.doc = doc();
  state.newer = null;
  state.dispute = false;
});

describe("a JSON copy of each reading (the PO, 2 Jan 2027)", () => {
  it("gives what the page shows, the day read, the check line and the method, open to any site", async () => {
    const { status, body, cors } = await get();
    expect(status).toBe(200);
    expect(cors).toBe("*");
    expect(body).toMatchObject({
      company: "Made Up Shop",
      document: "Terms of Service",
      source: "https://shop.test/terms",
      read_on: "2026-12-30",
      starts_on: null,
      replaced_by: null,
      checked_on: null,
      made_by: "This reading was made by AI. Not checked by us.",
    });
    expect(body.page).toMatch(/\/d\/made-up-shop-terms$/);
    expect(body.method).toMatch(/\/method$/);
    expect(typeof body.score).toBe("number");
    expect(body.points.map((p: { n: number }) => p.n)).toEqual([1, 2]);
    expect(body.points[0]).toEqual({
      n: 1,
      question: "Do they train AI on your data?",
      label: "C",
      answer: "In your favour",
      finding: "Does not train AI.",
      quotes: [{ text: "We do not train models on your data.", section: "Your data" }],
    });
  });

  it("never gives the model, the instructions' version or anything about who checked", async () => {
    state.doc = doc({ checked_at: "2026-12-31T02:00:00Z", checked_by_name: "Made Up Person" });
    const { body } = await get();
    const text = JSON.stringify(body);
    expect(text).not.toContain("never-shown");
    expect(text).not.toContain("Made Up Person");
    expect(body.checked_on).toBe("2026-12-31");
    expect(body.made_by).toBe("This reading was made by AI. Checked by us on 31 December 2026.");
  });

  it("is not there for Gambling, Adult, held, unfinished or waiting documents", async () => {
    for (const over of [{ industry: "Gambling" }, { industry: "Adult" }, { industry: "Held" }, { status: "reading" }, { awaiting_check: true }, { read_at: null }]) {
      state.doc = doc(over);
      expect((await get()).status, JSON.stringify(over)).toBe(404);
    }
    state.doc = null;
    expect((await get()).status).toBe(404);
  });

  it("says when a newer version replaced it, and points to it", async () => {
    state.newer = { slug: "made-up-shop-terms-2027", effective_on: "2027-01-01", industry: "Shopping" };
    expect((await get()).body.replaced_by).toMatch(/\/d\/made-up-shop-terms-2027$/);
  });

  it("is named in the reading page's metadata", () => {
    expect(readFileSync("app/d/[slug]/page.tsx", "utf8")).toContain('types: { "application/json": `/d/${data!.slug}/reading.json` }');
  });
});
