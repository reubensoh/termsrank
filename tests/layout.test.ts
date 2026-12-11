import { describe, expect, it, vi } from "vitest";

// The layout pulls in fonts, the session and sign-out; none of them matter to its metadata.
vi.mock("next/font/google", () => ({ Public_Sans: () => ({ variable: "" }), Source_Serif_4: () => ({ variable: "" }) }));
vi.mock("@/lib/supabase/server", () => ({ getViewer: async () => null }));
vi.mock("@/app/sign-in/actions", () => ({ signOut: vi.fn() }));

const { metadata } = await import("@/app/layout");

describe("layout metadata", () => {
  it("uses the signed tab title on the home page", () => {
    expect(metadata.title).toMatchObject({ default: "TermsRank: Fair terms, ranked." });
  });

  it("keeps the site name on other pages", () => {
    expect(metadata.title).toMatchObject({ template: "%s · TermsRank" });
  });
});
