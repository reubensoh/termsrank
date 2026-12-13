import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HELD_LINE } from "@/lib/copy";
import { ADMIN_INDUSTRIES, HIDDEN_INDUSTRIES, INDUSTRIES, isHidden, showable } from "@/lib/industries";

// Made up companies and readings only. No real document, no fetched text.
class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}
class NotFound extends Error {}

const state = vi.hoisted(() => ({
  viewer: null as null | { id: string; isAdmin: boolean },
  visible: null as null | Record<string, unknown>, // what the visitor's key returns for the page
  behind: null as null | { industry: string }, // what the server key sees
  list: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
  notFound: () => {
    throw new NotFound();
  },
}));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/app/_ui/live", () => ({ Live: () => null }));
vi.mock("@/app/_ui/open-all", () => ({ OpenAll: () => null }));
vi.mock("@/lib/supabase/server", () => {
  const chain = (rows: () => unknown) => ({
    select: () => ({
      eq: () => ({ maybeSingle: async () => ({ data: rows() }), order: async () => ({ data: state.list }) }),
    }),
    update: (v: Record<string, unknown>) => ({
      eq: async () => {
        state.updates.push(v);
        return { error: null };
      },
    }),
  });
  return {
    getViewer: async () => state.viewer,
    visitorClient: async () => ({ from: () => chain(() => state.visible) }),
    serverClient: () => ({ from: () => chain(() => state.behind) }),
  };
});

const { loadLeague } = await import("@/lib/league");
const { default: Page } = await import("@/app/d/[slug]/page");
const { setIndustry } = await import("@/app/actions");

const pts = (label: string) => Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label, finding: "It says this.", quotes: [] }));
const doc = (company: string, label: string, industry: string | null) => ({
  id: company,
  slug: company.toLowerCase(),
  company,
  title: "Terms",
  url: "https://example.com/terms",
  status: "done",
  doc_type: "terms",
  service_kind: "consumer",
  industry,
  read_at: "2026-12-10T00:00:00Z",
  own_date: null,
  word_count: 1000,
  model: "test-model",
  prompt_version: "test",
  clarity: null,
  other_docs: [],
  points: pts(label),
});

beforeEach(() => {
  state.viewer = null;
  state.visible = null;
  state.behind = null;
  state.list = [];
  state.updates = [];
});

describe("the hidden industries", () => {
  it("are Gambling, Government and Held, whatever the case or spacing", () => {
    expect(HIDDEN_INDUSTRIES).toEqual(["Gambling", "Government", "Held"]);
    for (const i of ["Gambling", " gambling ", "GOVERNMENT", "Held", "Gambling\n", "\tHeld"]) expect(isHidden(i)).toBe(true);
    for (const i of ["Finance", "Other", null, undefined, ""]) expect(isHidden(i)).toBe(false);
  });

  it("are never offered to the reader, and an admin may set any of them", () => {
    for (const i of HIDDEN_INDUSTRIES) {
      expect(INDUSTRIES).not.toContain(i);
      expect(ADMIN_INDUSTRIES).toContain(i);
    }
  });

  it("match the database rule word for word", () => {
    const sql = readFileSync("supabase/migrations/20261213120000_public_guard.sql", "utf8");
    const listed = sql.match(/not in \(([^)]*)\)/)![1].split(",").map((s) => s.trim().replace(/'/g, ""));
    expect(listed).toEqual(HIDDEN_INDUSTRIES.map((i) => i.toLowerCase()));
    // Spaces of any kind are dropped before the names are compared, as isHidden does.
    expect(sql).toContain("regexp_replace(lower(industry), '\\s', '', 'g')");
    expect(sql).toMatch(/exists \(select 1 from public\.admins a where a\.user_id = auth\.uid\(\)\)/);
  });

  it("leave the list before anything is counted", () => {
    expect(showable([doc("A", "C", "Finance"), doc("B", "C", "Gambling"), doc("C", "C", null)]).map((d) => d.company)).toEqual(["A", "C"]);
  });
});

describe("the tables", () => {
  it("never place a hidden document, and work out the median without it", async () => {
    state.list = [doc("Casino", "C", "Gambling"), doc("Council", "C", "Government"), doc("Pending", "C", "Held"), ...["One", "Two", "Three", "Four", "Five"].map((c, i) => doc(c, ["C", "CC", "N", "N", "R"][i], "Finance"))];
    const { docs, leagues } = await loadLeague();
    expect(docs.map((d) => d.company)).toEqual(["One", "Two", "Three", "Four", "Five"]);
    const terms = leagues["consumer-terms"];
    expect(terms.rows[0]).toMatchObject({ company: "One", rank: 1 });
    expect(terms.rows).toHaveLength(5);
    expect(terms.median).toBe(50);
  });
});

describe("a hidden document's page", () => {
  const render = async () => renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: "casino" }) } as never));

  it("shows the public one line and nothing of the document, when the database hides the row", async () => {
    state.behind = { industry: "Gambling" };
    const html = await render();
    expect(html).toContain(HELD_LINE);
    expect(html).not.toContain("Casino");
  });

  it("shows the public the same line, even before the database rule is in place", async () => {
    state.visible = doc("Casino", "C", "Gambling");
    const html = await render();
    expect(html).toContain(HELD_LINE);
    expect(html).not.toContain("Casino");
    expect(html).not.toContain("It says this.");
  });

  it("is not found when there is no such document", async () => {
    await expect(render()).rejects.toBeInstanceOf(NotFound);
  });

  it("opens for an admin, marked as hidden, with no place", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.visible = doc("Casino", "C", "Gambling");
    const html = await render();
    expect(html).toContain("Hidden from the public: Gambling.");
    expect(html).toContain("Casino");
    expect(html).not.toMatch(/\d+(st|nd|rd|th) of \d+ in/);
  });
});

describe("the admin industry tag", () => {
  const form = (industry: string) => {
    const f = new FormData();
    f.set("id", "doc-1");
    f.set("industry", industry);
    return f;
  };

  it("sends anyone but an admin away, and changes nothing", async () => {
    state.viewer = { id: "someone", isAdmin: false };
    await expect(setIndustry(form("Government"))).rejects.toMatchObject({ to: "/" });
    expect(state.updates).toEqual([]);
  });

  it("refuses a name outside the list", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    await expect(setIndustry(form("Casinos"))).rejects.toMatchObject({ to: "/admin?problem=industry" });
    expect(state.updates).toEqual([]);
  });

  it("lets a person set Government or Gambling", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    await expect(setIndustry(form("Government"))).rejects.toMatchObject({ to: "/admin" });
    await expect(setIndustry(form("Gambling"))).rejects.toMatchObject({ to: "/admin" });
    expect(state.updates).toEqual([{ industry: "Government" }, { industry: "Gambling" }]);
  });
});
