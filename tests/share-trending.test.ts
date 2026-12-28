import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Label } from "@/lib/questions";

// Counting shares for Trending (the PO, 28 Dec 2026), on four conditions: the count keeps only the document and the
// day; shared links stay plain; shares only reorder documents listed on views, capped at each day's views; and the
// privacy notice says so in the same release.
const state = vi.hoisted(() => ({ doc: null as unknown, viewer: null as unknown, agent: "", counted: [] as string[], asMember: false }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(state.agent ? { "user-agent": state.agent } : {}) }));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({}),
  getViewer: async () => state.viewer,
  // Signed out, a reading only its owner can see is not found; the member's own session would find it.
  publicClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.asMember ? null : state.doc }) }) }) }) }),
  visitorClient: async () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.doc }) }) }) }) }),
}));
vi.mock("@/lib/views", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/views")>()),
  countShare: async (id: string) => void state.counted.push(id),
}));
const { topTrending, topViewed, SHARE_WEIGHT, TRENDING_MIN } = await import("@/lib/trending");
const { shareCounted } = await import("@/app/share-action");
const { shareOf } = await import("@/lib/share");

const browser = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15";
const pts = (labels: Label[]) => labels.map((label, i) => ({ n: i + 1, label }));
const published = {
  id: "doc-1", slug: "shop.test-terms-ab12", company: "Shop", title: "Terms", status: "done", industry: "Shopping", awaiting_check: false,
  doc_type: "terms", read_at: "2026-12-28T00:00:00Z", effective_on: null, kind: "main", points: pts(["C", "N", "R", "CC", "X", "X", "X", "X"]),
};

describe("the Trending order", () => {
  it("adds five views for each share", () => {
    expect(SHARE_WEIGHT).toBe(5);
    const out = topTrending([
      { document_id: "a", views: 20, shares: 0 },
      { document_id: "b", views: 10, shares: 3 },
    ]);
    expect(out.map((t) => [t.id, t.weight])).toEqual([["b", 25], ["a", 20]]);
  });

  it("never counts a day's shares for more than that day's views", () => {
    const out = topTrending([
      { document_id: "a", views: 6, shares: 0 },
      { document_id: "a", views: 2, shares: 40 },
      { document_id: "b", views: 9, shares: 0 },
    ]);
    expect(out.find((t) => t.id === "a")).toMatchObject({ views: 8, shares: 2, weight: 18 });
  });

  it("lists a document on views alone: shares only reorder", () => {
    expect(TRENDING_MIN).toBe(5);
    const out = topTrending([
      { document_id: "few", views: 4, shares: 4 },
      { document_id: "enough", views: 5, shares: 0 },
    ]);
    expect(out.map((t) => t.id)).toEqual(["enough"]);
  });

  it("reads a day with no shares, or none recorded, as views only", () => {
    expect(topTrending([{ document_id: "a", views: 7 }, { document_id: "a", views: 1, shares: null }])).toEqual([{ id: "a", views: 8, shares: 0, weight: 8 }]);
  });

  it("leaves the admin page's most viewed list on views alone", () => {
    expect(topViewed([{ document_id: "a", views: 9 }, { document_id: "b", views: 6 }]).map((v) => v.id)).toEqual(["a", "b"]);
    expect(readFileSync("lib/numbers.ts", "utf8")).not.toContain("topTrending");
  });
});

describe("counting a share", () => {
  beforeEach(() => {
    state.doc = published;
    state.viewer = null;
    state.agent = browser;
    state.counted = [];
    state.asMember = false;
  });

  it("counts a person pressing share on a page that may be shared", async () => {
    await shareCounted(published.slug);
    expect(state.counted).toEqual(["doc-1"]);
  });

  it("never counts an admin, a robot, a page waiting for a check, or a page that may not be shared", async () => {
    state.viewer = { isAdmin: true };
    await shareCounted(published.slug);
    state.viewer = null;
    state.agent = "LinkedInBot/1.0";
    await shareCounted(published.slug);
    state.agent = browser;
    state.doc = { ...published, awaiting_check: true };
    await shareCounted(published.slug);
    for (const industry of ["Gambling", "Adult"]) {
      state.doc = { ...published, industry };
      expect(shareOf(state.doc as never)).toBeNull();
      await shareCounted(published.slug);
    }
    state.doc = null;
    await shareCounted(published.slug);
    expect(state.counted).toEqual([]);
  });

  it("never counts a reading only its owner can see: the page is read signed out", async () => {
    state.asMember = true;
    state.viewer = { isAdmin: false };
    await shareCounted(published.slug);
    expect(state.counted).toEqual([]);
    const action = readFileSync("app/share-action.ts", "utf8");
    expect(action).toContain("await publicClient().from(\"documents\")");
    expect(action).not.toContain("visitorClient");
  });

  it("takes nothing but a page address", async () => {
    await shareCounted("not a slug; drop table");
    await shareCounted(42 as never);
    expect(state.counted).toEqual([]);
    const action = readFileSync("app/share-action.ts", "utf8");
    expect(action).toContain("export async function shareCounted(slug: string)");
  });

  it("keeps only the document, the day and the count, for the server key alone", () => {
    const sql = readFileSync("supabase/migrations/20261228070000_document_shares.sql", "utf8");
    expect(sql).toContain("add column if not exists shares integer not null default 0 check (shares >= 0)");
    expect(sql).toContain("on conflict (document_id, day) do update set shares = public.document_views.shares + 1");
    expect(sql).toContain("revoke all on function public.count_share(uuid) from public, anon, authenticated;");
    expect(sql).toContain("grant execute on function public.count_share(uuid) to service_role;");
    expect(sql).toContain("has_function_privilege('anon', 'public.count_share(uuid)', 'execute')");
    expect(sql.replace(/--.*$/gm, "")).not.toMatch(/\bip\b|user_id|created_by|agent|cookie|network|referr/i);
  });
});

describe("the share buttons", () => {
  it("link to the plain page address, with no tag of ours and no script", () => {
    const share = shareOf(published as never)!;
    for (const link of [share.linkedin, share.x]) {
      const shared = new URL(link).searchParams.get("url")!;
      expect(shared).toBe(share.url);
      expect(new URL(shared).search).toBe("");
    }
    const row = readFileSync("app/_ui/share-row.tsx", "utf8");
    expect(row).not.toMatch(/<script|utm_|[?&]ref=|platform\.linkedin|platform\.twitter/);
    expect(row).toContain("onClick={counted}");
  });

  it("count a copied link only once it is copied", () => {
    const copy = readFileSync("app/_ui/copy-link.tsx", "utf8");
    expect(copy.indexOf("onCopied?.()")).toBeGreaterThan(copy.indexOf("await navigator.clipboard.writeText(url)"));
  });

  it("sit under every reading that may be shared", () => {
    expect(readFileSync("app/d/[slug]/page.tsx", "utf8")).toContain("{share && <ShareRow slug={doc.slug} url={share.url} linkedin={share.linkedin} x={share.x} />}");
  });
});
