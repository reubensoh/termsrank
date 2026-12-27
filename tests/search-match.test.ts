import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { matchesAll, searchWords } from "@/lib/search-match";

// The PO, 28 Dec 2026: "why isn't there a result for muse?" Search matches each word, on name, title and address.
describe("search", () => {
  const muse = ["Muse", "Supplemental Terms of Service", "AI tools", null, "https://muse.ai/terms"];

  it("finds a document by any word of its name, title or address, in any case", () => {
    for (const q of ["muse", "MUSE", "Muse AI", "muse.ai", "muse terms", "supplemental", "mu"]) expect(matchesAll(q, muse), q).toBe(true);
  });

  it("needs every word, and each must start a word", () => {
    expect(matchesAll("muse spotify", muse)).toBe(false);
    expect(matchesAll("use", muse)).toBe(false);
    expect(matchesAll("   ", muse)).toBe(false);
  });

  it("ignores accents and punctuation", () => {
    expect(searchWords("Société Générale, S.A.")).toEqual(["societe", "generale", "s", "a"]);
    expect(matchesAll("societe generale", ["Société Générale", null])).toBe(true);
  });

  it("lists documents too unranked to score by name, so a search never says Not read yet for them", () => {
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain("const unranked = term ? docs.filter((d) => !isMain(d) && !d.score.ranked && matches(d)).sort(byName) : [];");
    expect(home).toContain("found.length === 0 && unranked.length === 0 && denied.length === 0");
    expect(home).toContain("matchesAll(term, [d.company, d.title, d.industry, d.applies_to, d.url])");
  });
});
