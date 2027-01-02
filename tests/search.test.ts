import { describe, expect, it, vi } from "vitest";

// Opening the site to search engines (the PO, 26 Dec 2026). Made up companies only.
const state = vi.hoisted(() => ({ list: [] as Record<string, unknown>[], doc: null as Record<string, unknown> | null }));
vi.mock("@/lib/supabase/server", () => {
  const q: Record<string, unknown> = { select: () => q, eq: () => q, order: async () => ({ data: state.list }), maybeSingle: async () => ({ data: state.doc }) };
  return { publicClient: () => ({ from: () => q }), visitorClient: async () => ({ from: () => q }), serverClient: () => ({ from: () => q }), getViewer: async () => null };
});
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("@/lib/site-url", () => ({ siteUrl: () => "https://termsrank.com" }));
vi.mock("@/lib/card-place", () => ({ cardPlace: async () => null }));
vi.mock("@/lib/replacement-of", () => ({ replacementOf: async () => null }));

const { default: robots, PRIVATE_PATHS, TRAINING_CRAWLERS } = await import("@/app/robots");
const { default: sitemap, PUBLIC_PAGES } = await import("@/app/sitemap");
const { generateMetadata } = await import("@/app/d/[slug]/page");
const config = (await import("@/next.config")).default;

const row = (company: string, more: Record<string, unknown> = {}) => ({
  id: company,
  slug: company.toLowerCase(),
  company,
  title: "Terms",
  status: "done",
  awaiting_check: false,
  doc_type: "terms",
  service_kind: "consumer",
  industry: "Samples",
  read_at: "2026-12-10T00:00:00Z",
  effective_on: null,
  replaces: null,
  parent: null,
  checked_at: null,
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "C" })),
  ...more,
});

describe("search engines", () => {
  it("may read the public pages, never accounts or admin", () => {
    const r = robots();
    expect(r.rules).toEqual([
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      { userAgent: TRAINING_CRAWLERS, disallow: "/" },
    ]);
    for (const p of ["/admin", "/account", "/sign-in", "/sign-up", "/api/", "/auth/"]) expect(PRIVATE_PATHS).toContain(p);
    expect(r.sitemap).toBe("https://termsrank.com/sitemap.xml");
  });

  it("let search and answer engines in, and turn away crawlers that train AI models (26 Dec 2026)", () => {
    for (const bot of ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot", "Applebot-Extended"]) expect(TRAINING_CRAWLERS).toContain(bot);
    // Search crawlers are never refused, so a reading can be found from ChatGPT, Claude, Perplexity, Google and Apple.
    for (const bot of ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Applebot"]) {
      expect(TRAINING_CRAWLERS).not.toContain(bot);
    }
  });

  it("are told of the public pages and of each document a signed-out visitor sees", async () => {
    state.list = [row("Alpha"), row("Bets", { industry: "Gambling" }), row("Grown", { industry: "Adult" }), row("Later", { effective_on: "2999-01-01" })];
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.slice(0, PUBLIC_PAGES.length)).toEqual(["https://termsrank.com", ...PUBLIC_PAGES.slice(1).map((p) => `https://termsrank.com${p}`)]);
    expect(urls).toContain("https://termsrank.com/d/alpha");
    expect(urls).toContain("https://termsrank.com/d/later"); // not yet in force, but on the home page
    expect(urls.join(" ")).not.toMatch(/bets|grown/);
  });

  it("index a published document at its termsrank.com address, and never a gated one", async () => {
    state.doc = row("Alpha");
    const open = await generateMetadata({ params: Promise.resolve({ slug: "alpha" }) } as never);
    // Its JSON copy is named too (the PO, 2 Jan 2027).
    expect(open.alternates).toEqual({ canonical: "/d/alpha", types: { "application/json": "/d/alpha/reading.json" } });
    expect(open.robots).toBeUndefined();
    for (const more of [{ industry: "Gambling" }, { industry: "Adult" }, { awaiting_check: true }, { status: "failed" }]) {
      state.doc = row("Alpha", more);
      expect((await generateMetadata({ params: Promise.resolve({ slug: "alpha" }) } as never)).robots).toEqual({ index: false });
    }
    state.doc = null;
    expect((await generateMetadata({ params: Promise.resolve({ slug: "gone" }) } as never)).robots).toEqual({ index: false });
  });

  it("are kept off every vercel.app address by a header", async () => {
    const rules = await config.headers!();
    const rule = rules.find((r) => r.has?.some((h) => h.type === "host"))!;
    expect(rule.headers).toEqual([{ key: "X-Robots-Tag", value: "noindex" }]);
    const host = new RegExp(`^${(rule.has![0] as { value: string }).value}$`);
    expect(host.test("termsrank.vercel.app")).toBe(true);
    expect(host.test("termsrank-git-search-open-reubensoh.vercel.app")).toBe(true);
    expect(host.test("termsrank.com")).toBe(false);
  });
});
