import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COMING_SOON, MOST_READ, RECENTLY_READ } from "@/lib/copy";

// Made up documents and counts only.
const mk = (company: string, value: number, industry = "Shopping") => ({
  id: company.toLowerCase().replace(/ /g, "-"),
  slug: company.toLowerCase().replace(/ /g, "-"),
  company,
  title: "Terms",
  doc_type: "terms" as const,
  service_kind: "consumer",
  industry,
  score: { value, ranked: true },
});
const docs = [mk("Shop One", 50), mk("Shop Two", 40), mk("Shop Three", 30)];
const views = vi.hoisted(() => ({ list: [] as { id: string; views: number }[], fail: false }));

vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/readings-switch", async (real) => ({ ...(await real<typeof import("@/lib/readings-switch")>()), readingsOn: () => false }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ all: docs, docs, upcoming: [], leagues: league.splitLeagues(docs) }) };
});
vi.mock("@/lib/trending", async (real) => ({
  ...(await real<typeof import("@/lib/trending")>()),
  trending: async () => {
    if (views.fail) throw new Error("no counts");
    return views.list;
  },
}));

const { topViewed, firstDay } = await import("@/lib/trending");
const { default: Home } = await import("@/app/page");
const page = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));

beforeEach(() => Object.assign(views, { list: [], fail: false }));

describe("most read this week (22 Dec 2026)", () => {
  it("adds up each document's days, the most first, and leaves out a document with few views", () => {
    const rows = [
      { document_id: "a", views: 3 },
      { document_id: "b", views: 9 },
      { document_id: "a", views: 4 },
      { document_id: "c", views: 4 },
    ];
    expect(topViewed(rows)).toEqual([
      { id: "b", views: 9 },
      { id: "a", views: 7 },
    ]);
  });

  it("counts seven days, today included, in Singapore time", () => {
    expect(firstDay(new Date("2026-12-22T15:59:00Z"))).toBe("2026-12-16");
    expect(firstDay(new Date("2026-12-22T16:01:00Z"))).toBe("2026-12-17");
  });

  // Pin moved, 22 Dec 2026: the PO named it Trending and put it under the leaderboard, above Coming soon.
  it("shows on the home page as Trending, most read first, under the leaderboard", async () => {
    views.list = [
      { id: "shop-three", views: 12 },
      { id: "shop-one", views: 6 },
    ];
    const html = await page();
    const at = html.indexOf(`<h2>${MOST_READ}</h2>`);
    expect(MOST_READ).toBe("Trending");
    expect(at).toBeGreaterThan(html.indexOf(`<h2>${RECENTLY_READ}</h2>`));
    expect(html.indexOf('<table class="board')).toBeGreaterThan(-1);
    expect(at).toBeGreaterThan(html.indexOf('<table class="board'));
    const soon = html.indexOf(`<h2>${COMING_SOON}</h2>`);
    if (soon > -1) expect(at).toBeLessThan(soon);
    const list = html.slice(at, html.indexOf("</section>", at));
    expect(list.indexOf("Shop Three")).toBeLessThan(list.indexOf("Shop One"));
    expect(list).not.toContain("Shop Two");
  });

  it("never lists a document the visitor cannot see in the table", async () => {
    views.list = [{ id: "hidden-doc", views: 50 }];
    expect(await page()).not.toContain(`<h2>${MOST_READ}</h2>`);
  });

  it("is left out when nothing has enough views, or the counts cannot be read", async () => {
    expect(await page()).not.toContain(`<h2>${MOST_READ}</h2>`);
    views.fail = true;
    expect(await page()).toContain(`<h2>${RECENTLY_READ}</h2>`);
  });

  it("is left out of a search and an industry list", async () => {
    views.list = [{ id: "shop-one", views: 6 }];
    expect(await page({ q: "shop" })).not.toContain(`<h2>${MOST_READ}</h2>`);
    expect(await page({ i: "Shopping" })).not.toContain(`<h2>${MOST_READ}</h2>`);
  });
});
