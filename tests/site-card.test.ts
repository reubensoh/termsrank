import { describe, expect, it, vi } from "vitest";

const drawn = vi.hoisted(() => ({ args: [] as string[] }));
vi.mock("@/lib/card", () => ({ siteCard: (...a: string[]) => ((drawn.args = a), new Response("card")) }));

const { GET } = await import("@/app/card/route");
const { OPEN_GRAPH } = await import("@/lib/share");

describe("the site's share picture (21 Dec 2026)", () => {
  it("says what the share text says", () => {
    GET();
    expect(drawn.args).toEqual(["Know what you agree to.", "Discover companies that promise you more."]);
  });

  it("has a new address, so apps that keep old previews fetch it fresh", () => {
    expect(OPEN_GRAPH.images[0]).toMatchObject({ url: "/card?v=2", alt: "TermsRank: Know what you agree to." });
  });
});
