import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADDS_TO, METHOD_SCOPE } from "@/lib/copy";
import { isMain, medianFrom, splitLeagues, type Scored } from "@/lib/league";
import { parentTable } from "@/lib/parents";
import { score, type Label } from "@/lib/questions";

// The PO, 28 Dec 2026: "it's called termsrank, and we rank terms." Every document is ranked when it says enough. A
// document that is not a main one ranks only on the points it answers itself, and never moves a median or a parent.
const pts = (labels: Label[]) => labels.map((label, i) => ({ n: i + 1, label }));

describe("ranking every document (28 Dec 2026)", () => {
  it("ranks a main document on the points it ought to answer, found or not", () => {
    expect(score("terms", pts(["X", "X", "X", "X", "X", "X", "X", "X"])).ranked).toBe(true);
  });

  it("ranks a document that is not main only when it answers 4 points itself", () => {
    const three = pts(["C", "N", "R", "X", "X", "X", "X", "X"]);
    const four = pts(["C", "N", "R", "CC", "X", "X", "X", "X"]);
    expect(score("terms", three, undefined, false).ranked).toBe(false);
    expect(score("terms", four, undefined, false).ranked).toBe(true);
    // An unsteady point is not an answer.
    expect(score("terms", pts(["C", "N", "R", "U", "X", "X", "X", "X"]), undefined, false).ranked).toBe(false);
    // The value is worked out the same way either way.
    expect(score("terms", four, undefined, false).value).toBe(score("terms", four).value);
  });

  it("treats a document read before kinds were found as main", () => {
    expect(isMain({ kind: null })).toBe(true);
    expect(isMain({})).toBe(true);
    expect(isMain({ kind: "main" })).toBe(true);
    expect(isMain({ kind: "add_on" })).toBe(false);
  });

  const row = (id: string, value: number, kind: string | null, company = id, parent: string | null = null): Scored & { parent: string | null } => ({
    id,
    company,
    title: null,
    doc_type: "terms",
    service_kind: null,
    kind,
    parent,
    score: { value, ranked: true },
  });

  it("takes medians from main documents only, and still gives an add-on its place", () => {
    const mains = [10, 20, 30, 40, 50].map((v, i) => row(`m${i}`, v, "main"));
    const addOns = [0, 0, 0].map((v, i) => row(`a${i}`, v, "add_on"));
    expect(medianFrom([...mains, ...addOns])).toBe(30);
    expect(medianFrom([...mains.slice(0, 4), ...addOns])).toBeNull();
    const league = splitLeagues([...mains, ...addOns])["consumer-terms"];
    expect(league.median).toBe(30);
    expect(league.rows.map((d) => d.id)).toContain("a0");
  });

  it("keeps add-ons out of the parent table", () => {
    const docs = [
      row("f1", 40, "main", "Figma", "Figma"),
      row("f2", 60, "main", "FigJam", "Figma"),
      row("f3", 0, "add_on", "Figma AI", "Figma"),
      row("g1", 50, "main", "Gmail", "Google"),
      row("g2", 50, "main", "YouTube", "Google"),
      row("h1", 30, "main", "Insta", "Meta"),
      row("h2", 30, "main", "WhatsApp", "Meta"),
    ];
    const figma = parentTable(docs).find((p) => p.company === "Figma")!;
    expect(figma.score.value).toBe(50);
    expect(figma.services).toEqual(["FigJam", "Figma"]);
  });

  it("uses main documents only on every page that shows a median", () => {
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain("score(type, points, VALUE, isMain(doc))");
    expect(page).toContain("const median = medianFrom(inIndustry);");
    expect(page).toContain("inIndustry.filter(isMain)");
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain("const industryMedian = medianFrom(inIndustry);");
    expect(home).not.toMatch(/medianOf\(/);
    const numbers = readFileSync("lib/numbers.ts", "utf8");
    expect(numbers).toContain("isMain(docs.get(r.document_id) ?? {})");
  });

  it("says what a document that is not main adds to, from its own text, and no longer lists what to read together", () => {
    expect(ADDS_TO.line("Meta's Terms of Service")).toBe("These terms add to Meta's Terms of Service.");
    expect(ADDS_TO.together).toBe("Read them together.");
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain("isMain(doc) ? [] : await addsTo(slug, adult)");
    expect(page).not.toContain("READ_WITH");
    expect(page).not.toMatch(/<Named(By)? /);
  });

  it("says so on the method page", () => {
    expect(METHOD_SCOPE).toContain("Extra terms rank if they answer 4 points on their own.");
    expect(METHOD_SCOPE.join(" ")).not.toMatch(/main terms and privacy policy|not ranked/);
  });
});
