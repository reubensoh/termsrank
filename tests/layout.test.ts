import { describe, expect, it, vi } from "vitest";

// The layout pulls in fonts, the session and sign-out; none of them matter to its metadata.
vi.mock("next/font/google", () => ({ Public_Sans: () => ({ variable: "" }), Source_Serif_4: () => ({ variable: "" }) }));
vi.mock("@/lib/supabase/server", () => ({ getViewer: async () => null }));
vi.mock("@/app/sign-in/actions", () => ({ signOut: vi.fn() }));

const { metadata } = await import("@/app/layout");

describe("layout metadata", () => {
  it("uses the tab title on the home page", () => {
    expect(metadata.title).toMatchObject({ default: "TermsRank: Terms and policies, ranked" });
  });

  it("keeps the site name on other pages", () => {
    expect(metadata.title).toMatchObject({ template: "%s · TermsRank" });
  });

  it("gives other pages no share headline of their own, so they keep their titles (21 Dec 2026)", () => {
    expect(metadata.openGraph).not.toHaveProperty("title");
    expect(metadata.description).toBe("Discover companies that promise you more.");
  });
});
