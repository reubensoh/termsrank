import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Made up document and text only.
const state = vi.hoisted(() => ({ viewer: null as null | { id: string; isAdmin: boolean } }));
const rows: Record<string, unknown> = {
  documents: { id: "d1", slug: "shop-terms", company: "Sample Shop", url: "https://shop.test/terms", paste_count: 1 },
  document_texts: { body: "Sample terms.\nYou may close your account." },
};
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error("redirect"), { to });
  },
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({ from: (t: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[t] }) }) }) }) }),
}));
const { default: Page } = await import("@/app/admin/text/[id]/page");
const open = async () => renderToStaticMarkup(await Page({ params: Promise.resolve({ id: "d1" }) } as never));

describe("the text an admin checks before publishing", () => {
  it("shows the pasted text, its source and the reading, to an admin", async () => {
    state.viewer = { id: "a1", isAdmin: true };
    const html = await open();
    expect(html).toContain("Pasted text");
    expect(html).toContain("You may close your account.");
    expect(html).toContain('href="https://shop.test/terms"');
    expect(html).toContain('href="/d/shop-terms"');
  });

  it("is never shown to anyone else", async () => {
    for (const viewer of [null, { id: "p1", isAdmin: false }]) {
      state.viewer = viewer;
      await expect(open()).rejects.toMatchObject({ to: "/" });
    }
  });

  it("is linked from each finished document in the admin list", () => {
    const s = readFileSync("app/admin/page.tsx", "utf8");
    expect(s).toContain("href={`/admin/text/${d.id}`}");
    expect(s).toContain('"See the pasted text"');
  });
});
