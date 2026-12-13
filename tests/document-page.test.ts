import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Made up documents and readings: no real company, no fetched text.
type Doc = { id: string; slug: string; company: string; title: string; doc_type: "terms" | "privacy"; service_kind: string; industry: string; score: { value: number; ranked: boolean } };
const mk = (id: string, value: number, doc_type: Doc["doc_type"], service_kind: string): Doc => ({
  id,
  slug: id,
  company: `Sample ${id}`,
  title: "Doc",
  doc_type,
  service_kind,
  industry: "Samples",
  score: { value, ranked: true },
});
const docs = [
  ...[90, 80, 70, 60, 50].map((v, i) => mk(`ct${i}`, v, "terms", "consumer")),
  // Scored so the median of all seven (80) differs from consumer terms' own (70).
  mk("bp0", 99, "privacy", "business"),
  mk("bp1", 95, "privacy", "business"),
];

const reading = (id: string, doc_type: string, service_kind: string) => ({
  id,
  slug: id,
  status: "done",
  company: `Sample ${id}`,
  title: "Doc",
  url: "https://example.com/doc",
  doc_type,
  service_kind,
  industry: "Samples",
  read_at: "2026-12-10T00:00:00Z",
  own_date: "1 December 2026",
  word_count: 1000,
  model: "test-model",
  prompt_version: "test",
  clarity: null,
  other_docs: [],
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "N", finding: "It says nothing on this point.", quotes: [] })),
});

const current = { doc: reading("ct1", "terms", "consumer") };
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => null,
  visitorClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: current.doc }) }) }) }),
  }),
}));
vi.mock("@/app/_ui/live", () => ({ Live: () => null }));
vi.mock("@/app/_ui/open-all", () => ({ OpenAll: () => null }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ docs, leagues: league.splitLeagues(docs) }) };
});
const { default: Page } = await import("@/app/d/[slug]/page");
const render = async (doc: ReturnType<typeof reading>) => {
  current.doc = doc;
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: doc.slug }) } as never));
};

describe("the document page", () => {
  it("gives the place in the document's own league", async () => {
    const html = await render(reading("ct1", "terms", "consumer"));
    expect(html).toContain("2nd of 5 in consumer terms of service.");
    expect(html).toContain("Median 70.0");
    expect(html).toContain("left:70%");
    expect(html).toContain('href="/">← League table</a>');
  });

  it("leads back to its own league, and shows no median for a small one", async () => {
    const html = await render(reading("bp1", "privacy", "business"));
    expect(html).toContain("2nd of 2 in business privacy policies.");
    expect(html).not.toContain("Median");
    expect(html).not.toContain("<u ");
    expect(html).toContain('href="/?for=business&amp;kind=privacy">← League table</a>');
  });

  it("heads the eight points with the signed line", async () => {
    const html = await render(reading("ct0", "terms", "consumer"));
    expect(html).toContain("The eight points, in the document&#x27;s own words");
    expect(html).not.toContain("What did you agree to?");
  });
});
