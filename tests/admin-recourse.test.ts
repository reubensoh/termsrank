import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RECOURSE_MARKER } from "@/lib/copy";

// Made up documents only.
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/app/actions", () => ({ readMany: vi.fn(), readPasted: vi.fn(), removeDoc: vi.fn(), setIndustry: vi.fn(), setFacts: vi.fn(), publishDoc: vi.fn(), readAgain: vi.fn(), readOlder: vi.fn(), setAllowance: vi.fn() }));
const result = vi.hoisted(() => ({ error: null as null | { message: string } }));
const docs = [
  { id: "a", slug: "a", company: "Shop A", url: "https://a.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: true }] },
  { id: "b", slug: "b", company: "Shop B", url: "https://b.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: false }] },
  { id: "c", slug: "c", company: "Shop C", url: "https://c.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: true }] },
];
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => ({ id: "admin", isAdmin: true }),
  // The admin list is read with the server key: the public key cannot read a link's error or tries.
  serverClient: () => ({
    rpc: async () => ({ data: [{ email: "tester@shop.test", free_readings: 10 }], error: null }),
    from: () => ({ select: () => ({ order: async () => (result.error ? { data: null, error: result.error } : { data: docs, error: null }) }) }),
  }),
}));
const { default: Admin } = await import("@/app/admin/page");

describe("the admin page", () => {
  it("counts the point 7 labels the recourse rule set, and marks each one", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain(`<p>${RECOURSE_MARKER}: 2</p>`);
    expect(html.split(`<span class="problem">${RECOURSE_MARKER}</span>`)).toHaveLength(3);
  });

  it("lists the people given their own number of free readings", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain("<li>tester@shop.test: 10</li>");
  });

  it("stops, rather than show an empty list, when the query fails", async () => {
    result.error = { message: "column points.raised_by_rule does not exist" };
    await expect(Admin({ searchParams: Promise.resolve({}) } as never)).rejects.toThrow("raised_by_rule");
    result.error = null;
  });
});
