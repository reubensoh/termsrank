import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// A pasted reading the system held as not a main document seemed to vanish (the PO, 26 Dec 2026): it is in no table and
// only in a closed list on /admin. Its own page now tells an admin why, with the way to show it. Made up values only.
const state = vi.hoisted(() => ({ viewer: null as null | { id: string; isAdmin: boolean } }));
const held = {
  id: "h1",
  slug: "shop.test-extra-ab12",
  status: "done",
  industry: "Held",
  held_from: "AI tools",
  kind: "add_on",
  kind_by: "reader",
  kind_quote: "These Supplemental Terms apply to the Assistant product.",
  same_as: null,
  awaiting_check: false,
};
vi.mock("@/app/actions", () => ({ pasteOwn: vi.fn(), readPasted: vi.fn(), showAnyway: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (test reader)" }) }));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: held }) }) }) }) }),
  visitorClient: async () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }),
}));
vi.mock("@/lib/sub-shown", async (real) => ({
  ...(await real<typeof import("@/lib/sub-shown")>()),
  mainOf: async () => null,
  shownSub: async () => ({
    ...held,
    company: "Shop",
    title: "Supplemental Terms",
    doc_type: "terms",
    url: "https://shop.test/extra",
    read_at: "2026-12-26T09:20:00Z",
    word_count: 3000,
    own_date: null,
    checked_at: null,
    points: [{ n: 1, label: "R", finding: "It says the company may use your content.", quotes: [] }],
  }),
}));
const { default: Page } = await import("@/app/d/[slug]/page");
const open = async () => renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: held.slug }), searchParams: Promise.resolve({}) } as never));

describe("a document the system held as not a main one", () => {
  it("tells an admin why, on its own page, with the way to show it", async () => {
    state.viewer = { id: "a", isAdmin: true };
    const html = await open();
    expect(html).toContain("Admins only. The system held this as not a main document. Held: terms for one feature or place.");
    expect(html).toContain("These Supplemental Terms apply to the Assistant product.");
    expect(html).toContain("Show it anyway");
    expect(html).toContain(`name="back" value="/d/${held.slug}"`);
  });

  it("says nothing of it to anyone else", async () => {
    for (const viewer of [null, { id: "m", isAdmin: false }]) {
      state.viewer = viewer;
      const html = await open();
      expect(html).toContain("Supplemental Terms");
      expect(html).not.toContain("Admins only");
      expect(html).not.toContain("Show it anyway");
    }
  });
});
