import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const drawn = vi.hoisted(() => ({ args: null as null | unknown[] }));
vi.mock("@/lib/card", () => ({ siteCard: (...a: unknown[]) => ((drawn.args = a), new Response("card")) }));

const { GET } = await import("@/app/card/route");
const { OPEN_GRAPH } = await import("@/lib/share");

describe("the site's share picture (21 Dec 2026)", () => {
  it("is the site's own card, with nothing passed in", () => {
    GET();
    expect(drawn.args).toEqual([]);
  });

  it("is the mark and name, large, and one line that never wraps (Grace's design)", () => {
    const card = readFileSync("lib/card.tsx", "utf8");
    const site = card.slice(card.indexOf("export const siteCard"), card.indexOf("type DocCard"));
    expect(site).toContain("<Mark size={132} />");
    expect(site).toContain("{SITE}</div>");
    expect(site).toContain('whiteSpace: "nowrap" }}>{SHARE_HEADLINE}</div>');
    expect(site).not.toContain("DESCRIPTION");
  });

  it("has a new address, so apps that keep old previews fetch it fresh", () => {
    expect(OPEN_GRAPH.images[0]).toMatchObject({ url: "/card?v=3", alt: "TermsRank: Know what you agree to." });
  });
});
