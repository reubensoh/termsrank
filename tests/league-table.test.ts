import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { barLabel, OPEN_ROW, scoredOn, TABLE_CAPTION } from "@/lib/copy";
import { labelWords, POINTS } from "@/lib/questions";

// Made up documents: no real company, no fetched text.
type Doc = {
  id: string;
  slug: string;
  company: string;
  title: string;
  doc_type: "terms" | "privacy";
  service_kind: string;
  industry: string;
  score: { value: number; ranked: boolean; applying: number };
  points: { n: number; label: string }[];
};
const mk = (company: string, value: number, doc_type: Doc["doc_type"] = "terms", service_kind = "consumer"): Doc => ({
  id: company,
  slug: company.toLowerCase().replace(/ /g, "-"),
  company,
  title: doc_type === "terms" ? "Terms" : "Privacy",
  doc_type,
  service_kind,
  industry: "Samples",
  score: { value, ranked: true, applying: 4 },
  points: [{ n: 1, label: "C" }, { n: 5, label: "N" }, { n: 6, label: "R" }, { n: 7, label: "CC" }],
});
// 25 consumer terms (Sample 02 and Sample 03 share second place), 2 business terms, 1 consumer privacy policy.
const consumerTerms = Array.from({ length: 25 }, (_, i) => mk(`Sample ${String(i + 1).padStart(2, "0")}`, i === 2 ? 89 : 90 - i));
const docs = [
  ...consumerTerms,
  mk("Firm One", 70, "terms", "business"),
  mk("Firm Two", 60, "terms", "business"),
  { ...mk("Firm Three", 50, "terms", "business"), industry: " " },
  mk("Private One", 55, "privacy"),
];
const table = consumerTerms.slice(0, 3);

// The search box uses the router; these tests render the page outside Next, so it is faked.
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/readings-switch", async (real) => ({ ...(await real<typeof import("@/lib/readings-switch")>()), readingsOn: () => false }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ all: docs, docs, upcoming: [], leagues: league.splitLeagues(docs) }) };
});
const { default: Home, metadata: homeMeta } = await import("@/app/page");
const page = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));
const html = await page();

describe("the league table", () => {
  it("tells screen readers how it is ranked", () => {
    expect(html).toContain(`<caption class="sr">${TABLE_CAPTION}</caption>`);
    expect(html).toMatch(/<th class="sc"[^>]*aria-sort="descending"[^>]*><a class="sort" href="\/\?order=asc">Protection <span aria-hidden="true">▼<\/span><\/a><\/th>/);
  });

  it("labels each bar with its own score", () => {
    for (const d of table) expect(html).toContain(`aria-label="${barLabel(d.score.value)}"`);
  });

  it("sets the median for the column hairline", () => {
    expect(html).toContain("--med:0.78");
  });

  it("centres the hairline on the tick, and hides both where bars are hidden", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const line = css.match(/\.board td\.sc::after\s*{[^}]*}/)?.[0] ?? "";
    expect(line).toContain("margin-left: -0.5px");
    expect(line).toContain("calc(var(--pad) + var(--bx) + var(--gap) + (100% - 2 * var(--pad) - var(--bx) - var(--gap)) * var(--med))");
    const phone = css.match(/@media \(max-width: 640px\)\s*{[^@]*table\.board[^@]*}/)?.[0] ?? "";
    expect(phone).toMatch(/\.board \.bar, \.board td\.sc::after\s*{\s*display:\s*none/);
  });

  it("starts an open row's words where the document's name starts, at every width (the PO, 29 Dec 2026)", () => {
    const css = readFileSync("app/globals.css", "utf8");
    // The rank column and the open row's indent are one value; the cell padding is the same on both rows.
    expect(css).toMatch(/\.board th\.rank\s*{\s*width:\s*var\(--rank\)/);
    expect(css.match(/\.det-in\s*{[^}]*}/)?.[0]).toContain("padding-left: var(--rank)");
    expect(css).not.toMatch(/\.det-in\s*{[^}]*padding-left:\s*(0|calc)/);
    expect(css).not.toMatch(/\.board th\.rank\s*{[^}]*width:\s*\d/);
    for (const w of ["80px", "64px", "40px"]) expect(css).toContain(`--rank: ${w};`);
  });
});

describe("the leagues on the home page", () => {
  it("opens on consumer terms of service, with its own median", async () => {
    expect(html).toContain("<h2>Consumer terms of service");
    expect(html).toContain("Median 78.0 across 25 documents.");
    expect(html).toMatch(/<a aria-current="true" href="\/">For consumers<\/a>/);
    expect(html).toContain('href="/?for=business">For businesses</a>');
    expect(html).toContain('href="/?kind=privacy">Privacy policies</a>');
  });

  it("marks a shared place with = on every row, and says joint for screen readers", () => {
    const board = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
    expect(board.match(/<span class="eq">=<\/span>2/g)).toHaveLength(2);
    expect(board.match(/<span class="sr">joint 2nd<\/span>/g)).toHaveLength(2);
  });

  it("shows 20 rows, then a link for 20 more that keeps the place on screen", async () => {
    expect(html.match(/<tr>/g)!.length - 1).toBe(20);
    expect(html).toContain('<a href="/?show=40">Show 20 more</a>');
    const all = await page({ show: "40" });
    expect(all.match(/<tr>/g)!.length - 1).toBe(25);
    expect(all).not.toContain("Show 20 more");
  });

  it("offers a way back to the first 20 once more are shown, and not before (30 Dec 2026)", async () => {
    expect(html).not.toContain("Show fewer");
    expect(await page({ show: "40" })).toContain('<a href="/#leaderboard">Show fewer</a>');
    expect(await page({ show: "40", order: "asc" })).toContain('<a href="/?order=asc#leaderboard">Show fewer</a>');
  });

  it("flips to lowest first without changing the places", async () => {
    const low = await page({ order: "asc" });
    expect(low).toContain('<caption class="sr">Ranked by score, lowest first.</caption>');
    expect(low).toContain('aria-sort="ascending"');
    expect(low).toMatch(/<a class="sort" href="\/">Protection <span aria-hidden="true">▲<\/span><\/a>/);
    expect(low).toMatch(/<tbody><tr><td class="rank num">25<\/td>/);
  });

  it("gives a small league no median, no tick and no hairline", async () => {
    const firms = await page({ for: "business" });
    expect(firms).toContain("<h2>Business terms of service");
    expect(firms).not.toContain("Median");
    expect(firms).toContain('class="board nomed"');
    expect(firms).not.toContain("<u ");
  });

  it("searches every league and names each result's audience", async () => {
    const found = await page({ q: "firm" });
    expect(found).toContain("Firm One");
    // Moved pin (29 Dec 2026): a result names the document by its own title.
    expect(found).toContain("Terms · For businesses · Samples");
    expect(found).not.toContain("Show 20 more");
  });

  it("does not invite a paste while readings are off", async () => {
    const none = await page({ q: "nobody" });
    expect(none).toContain("Not read yet. New readings are switched off right now.");
    expect(none).not.toContain("Paste the link");
  });

  it("keeps the rows shown when the order flips, and the order when showing more", async () => {
    const forty = await page({ show: "40" });
    expect(forty).toContain('<a class="sort" href="/?order=asc&amp;show=40">');
    const low = await page({ order: "asc" });
    expect(low).toContain('<a href="/?order=asc&amp;show=40">Show 20 more</a>');
  });

  it("opens an industry inside the league, with its own places, and keeps it on sort", async () => {
    // A made up name in the address never reaches a heading.
    expect(await page({ i: "Some made up words" })).not.toContain("made up words");
    const samples = await page({ i: "Samples" });
    expect(samples).toContain("Samples league");
    expect(samples).toContain('<a class="sort" href="/?i=Samples&amp;order=asc">');
    expect(samples).toContain('<a href="/?i=Samples&amp;show=40">Show 20 more</a>');
  });

  it("opens the Other industry, for documents with no industry", async () => {
    const other = await page({ for: "business", i: "Other" });
    expect(other).toContain("Firm Three");
    expect(other).not.toContain("Not read yet");
  });

  it("says so when a league has nothing to show", async () => {
    const empty = await page({ for: "business", kind: "privacy" });
    expect(empty).toContain("<h2>Business privacy policies");
    expect(empty).toContain("Not read yet. New readings are switched off right now.");
  });

  it("gives each search result its own league's place", async () => {
    const found = await page({ q: "firm" });
    expect(found).toMatch(/<td class="rank num">2<\/td><td class="who"><button type="button" class="rowb" id="rowb-Firm Two" aria-expanded="false" aria-controls="det-Firm Two">Firm Two/);
  });

  it("marks a shared place in the industry minis too", () => {
    expect(html).toMatch(/<i class="num"><span aria-hidden="true"><span class="eq">=<\/span>2<\/span><span class="sr">joint 2nd<\/span><\/i>/);
  });

  it("opens a row in place to show its eight points, with a link to the full reading (21 Dec 2026)", async () => {
    const board = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
    // The name is the button that opens the row; the row's points start hidden, one row of detail for each.
    expect(board).toContain('<button type="button" class="rowb" id="rowb-Sample 01" aria-expanded="false" aria-controls="det-Sample 01">Sample 01</button>');
    expect(board).toContain('<tr class="det" id="det-Sample 01" hidden=""><td colSpan="5">');
    expect(board.match(/<tr class="det"/g)).toHaveLength(20);
    const det = board.slice(board.indexOf('id="det-Sample 01"'), board.indexOf('id="rowb-Sample 02"'));
    // Today's short names, all five labels in the key, the signed count line, and the link. No flag, no country code.
    for (const p of POINTS) expect(det).toContain(`${p.n} ${p.short}`);
    for (const l of ["C", "CC", "N", "R", "X"] as const) expect(det).toContain(labelWords(l, 0).replace("'", "&#x27;"));
    expect(det).toContain(`<b>${scoredOn(4)}</b>`);
    expect(det).toContain(`<a href="/d/sample-01">${OPEN_ROW.full}</a>`);
    expect(det).not.toMatch(/flag|🇺🇸|\bUS\b/);
    // Its region in words, only when the document names one.
    expect(det).not.toContain("For people in");
    const one = await page({ q: "sample 01" });
    expect(one).not.toContain("For people in");
  });

  it("shares the home page with the PO's headline and the site's card (21 Dec 2026)", () => {
    expect(homeMeta.openGraph).toMatchObject({ title: "TermsRank: Know what you agree to.", siteName: "TermsRank", images: [{ url: "/card?v=3" }] });
    expect(homeMeta.twitter).toMatchObject({ card: "summary_large_image", title: "TermsRank: Know what you agree to." });
  });

  // Pin moved 28 Dec 2026: the AI line ("Scores come from AI readings.") now links the method page once, before the
  // first list. The How we score link still sits under the table.
  it("keeps the How we score link under the table, and the AI line's link before the lists", () => {
    expect(html.split('href="/method"')).toHaveLength(3);
    expect(html.lastIndexOf('href="/method"')).toBeGreaterThan(html.indexOf("</table>"));
    expect(html.indexOf('<p class="ai-list"><a href="/method">Scores come from AI readings.</a></p>')).toBeLessThan(html.indexOf("<table"));
  });
});

describe("the signed table lines", () => {
  it("keep their words exactly", () => {
    expect(TABLE_CAPTION).toBe("Ranked by score, highest first.");
    // Pins moved 28 Dec 2026: one name for the score, "Protection" (the PO, on the CMO's pick).
    expect(barLabel(62.5)).toBe("Protection score 62.5 out of 100.");
    expect(barLabel(70)).toBe("Protection score 70.0 out of 100.");
  });

  it("stay short, with no dashes", () => {
    for (const line of [TABLE_CAPTION, barLabel(62.5)]) {
      expect(line).not.toMatch(/[—–]/);
      for (const sentence of line.split(/(?<=[.?!])\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(10);
    }
  });
});
