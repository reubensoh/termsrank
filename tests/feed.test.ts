import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Made-up documents and a fake database: every outside call is faked.
const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], checks: [] as { id: string; checked_at: string | null }[] }));

vi.mock("@/lib/supabase/server", () => {
  const db = {
    from: () => {
      let cols = "";
      const q = {
        select: (c: string) => ((cols = c), q),
        eq: () => q,
        in: () => q,
        order: () => q,
        then: (ok: (v: unknown) => unknown) => ok({ data: cols === "id, checked_at" ? state.checks : structuredClone(state.rows) }),
      };
      return q;
    },
  };
  return { publicClient: () => db, serverClient: () => db, visitorClient: async () => db, getViewer: async () => null };
});
vi.mock("next/server", () => ({ connection: async () => {} }));

const feed = await import("@/app/feed.xml/route");
const list = await import("@/app/readings.json/route");

const row = (slug: string, company: string, read_at: string, over: Record<string, unknown> = {}) => ({
  id: `id-${slug}`,
  slug,
  url: `https://${slug}.test/terms`,
  replaces: null,
  company,
  title: "Terms of Service",
  doc_type: "terms",
  industry: "Shopping",
  service_kind: "consumer",
  read_at,
  effective_on: null,
  parent: null,
  board_parent: null,
  applies_to: null,
  clarity_measures: null,
  prompt_version: "v",
  kind: "main",
  points: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, label: "C" })),
  ...over,
});

beforeEach(() => {
  state.rows = [
    row("alpha", "Alpha & Co", "2026-12-20T10:00:00Z"),
    row("beta", "Beta", "2026-12-30T10:00:00Z"),
    row("bets", "Bets Ltd", "2026-12-31T10:00:00Z", { industry: "Gambling" }),
    row("grown", "Grown Up", "2026-12-31T10:00:00Z", { industry: "Adult" }),
    row("held", "Held One", "2026-12-31T10:00:00Z", { industry: "Held" }),
  ];
  state.checks = [{ id: "id-alpha", checked_at: "2026-12-21T01:00:00Z" }];
});

describe("the JSON list of readings (the PO, 2 Jan 2027)", () => {
  it("lists what a signed-out visitor sees, newest first, with addresses, dates and score, open to any site", async () => {
    const res = await list.GET();
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const body = await res.json();
    expect(body.site).toBe("TermsRank");
    expect(body.readings.map((r: { company: string }) => r.company)).toEqual(["Beta", "Alpha & Co"]);
    expect(body.readings[1]).toMatchObject({ document: "Terms of Service", source: "https://alpha.test/terms", read_on: "2026-12-20", starts_on: null, checked_on: "2026-12-21" });
    expect(body.readings[1].page).toMatch(/\/d\/alpha$/);
    expect(body.readings[1].json).toMatch(/\/d\/alpha\/reading\.json$/);
    expect(typeof body.readings[1].score).toBe("number");
    expect(JSON.stringify(body)).not.toMatch(/Bets|Grown|Held One|prompt_version/);
  });
});

describe("the RSS feed (the PO, 2 Jan 2027)", () => {
  it("is RSS with the newest readings first, the score and the check line, and nothing gated", async () => {
    const res = await feed.GET();
    expect(res.headers.get("content-type")).toBe("application/rss+xml; charset=utf-8");
    const xml = await res.text();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0"');
    expect(xml.indexOf("<title>Beta Terms of Service</title>")).toBeLessThan(xml.indexOf("<title>Alpha &amp; Co Terms of Service</title>"));
    expect(xml).toMatch(/<description>Alpha &amp; Co Terms of Service: [\d.]+ out of 100\. Checked by us on 21 December 2026\.<\/description>/);
    expect(xml).toContain("#read-2026-12-20</guid>");
    expect(xml).not.toMatch(/Bets|Grown|Held One/);
  });

  it("is named in every page's metadata", () => {
    expect(readFileSync("app/layout.tsx", "utf8")).toContain('alternates: { types: { "application/rss+xml": "/feed.xml", "application/json": "/readings.json" } },');
  });
});
