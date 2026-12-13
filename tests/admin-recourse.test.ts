import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RECOURSE_MARKER } from "@/lib/copy";

// Made up documents only.
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/app/actions", () => ({ readMany: vi.fn(), readPasted: vi.fn(), removeDoc: vi.fn(), setIndustry: vi.fn() }));
const docs = [
  { id: "a", slug: "a", company: "Shop A", url: "https://a.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: true }] },
  { id: "b", slug: "b", company: "Shop B", url: "https://b.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: false }] },
  { id: "c", slug: "c", company: "Shop C", url: "https://c.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: true }] },
];
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => ({ id: "admin", isAdmin: true }),
  visitorClient: async () => ({ from: () => ({ select: () => ({ order: async () => ({ data: docs }) }) }) }),
}));
const { default: Admin } = await import("@/app/admin/page");

describe("the admin page", () => {
  it("counts the point 7 labels the recourse rule set, and marks each one", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain(`<p>${RECOURSE_MARKER}: 2</p>`);
    expect(html.split(`<span class="problem">${RECOURSE_MARKER}</span>`)).toHaveLength(3);
  });
});
