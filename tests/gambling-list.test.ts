import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GAMBLING_SCOPE } from "@/lib/copy";

// Made up documents only: no real company, no fetched text.
const mk = (company: string, value: number, industry: string) => ({
  id: company,
  slug: company.toLowerCase().replace(/ /g, "-"),
  company,
  title: "Terms",
  doc_type: "terms" as const,
  service_kind: "consumer",
  industry,
  score: { value, ranked: true },
});
const docs = [mk("Bet One", 60, "Gambling"), mk("Bet Two", 40, "Gambling"), mk("Bet Three", 30, "Gambling"), mk("Council One", 70, "Government"), mk("Shop One", 50, "Shopping")];

// The search box uses the router; these tests render the page outside Next, so it is faked.
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/readings-switch", async (real) => ({ ...(await real<typeof import("@/lib/readings-switch")>()), readingsOn: () => false }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ all: docs, docs, upcoming: [], leagues: league.splitLeagues(docs) }) };
});
const { default: Home } = await import("@/app/page");
const page = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));

describe("Gambling and Government on the home page", () => {
  it("rank in the main table like any other document", async () => {
    const html = await page();
    for (const name of ["Bet One", "Bet Two", "Council One"]) expect(html).toContain(name);
    expect(html).toMatch(/<td class="rank num">1<\/td><td class="who"><button type="button" class="rowb"[^>]*>Council One/);
  });

  it("put the scope line under the Gambling list, before its table", async () => {
    const html = await page({ i: "Gambling" });
    const at = html.indexOf(GAMBLING_SCOPE);
    expect(at).toBeGreaterThan(html.indexOf("Gambling league"));
    expect(at).toBeLessThan(html.indexOf("<table"));
  });

  it("keep the scope line off every other list and the main table", async () => {
    expect(await page()).not.toContain(GAMBLING_SCOPE);
    expect(await page({ i: "Government" })).not.toContain(GAMBLING_SCOPE);
    expect(await page({ i: "Shopping" })).not.toContain(GAMBLING_SCOPE);
  });
});
