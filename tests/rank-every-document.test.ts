import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADDS_TO, METHOD_SCOPE, withRegion } from "@/lib/copy";
import { docName, isMain, medianFrom, shownScore, splitLeagues, type Scored } from "@/lib/league";
import { shareOf } from "@/lib/share";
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
    // Pin moved 1 Jan 2027: the company board's median is of company averages, which lib/companies.ts builds from main
    // documents only. No other median on the home page.
    expect(home).toContain("medianOf(companyRows.map((c) => c.score.value))");
    expect(home.replace("medianOf(companyRows.map((c) => c.score.value))", "")).not.toMatch(/medianOf\(/);
    expect(readFileSync("lib/companies.ts", "utf8")).toContain("if (!isMain(d) || audienceOf(d) !== audience) continue;");
    const numbers = readFileSync("lib/numbers.ts", "utf8");
    expect(numbers).toContain("isMain(docs.get(r.document_id) ?? {})");
  });

  it("says what a document that is not main adds to, from its own text, and no longer lists what to read together", () => {
    expect(ADDS_TO.together).toBe("Read them together.");
    // It says only what the reader's list supports: these also apply, never which is the main one.
    expect(ADDS_TO.lead).toBe("It says these also apply:");
    expect(Object.values(ADDS_TO).join(" ")).not.toMatch(/add to/);
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain("isMain(doc) ? [] : await addsTo(slug, adult)");
    expect(page).not.toContain("READ_WITH");
    // The old words are gone, so nobody reuses them.
    expect(readFileSync("lib/copy.ts", "utf8")).not.toMatch(/READ_WITH|add to the documents they name|Terms that add to this one/);
    expect(page).not.toMatch(/<Named(By)? /);
  });

  // Two gaps, closed before merge (28 Dec 2026).
  it("shows no number for a document that is not main and not ranked, anywhere", () => {
    expect(shownScore({ kind: "rules", score: { value: 25, ranked: false } })).toBeNull();
    expect(shownScore({ kind: "add_on", score: { value: 75, ranked: true } })).toBe("75.0");
    expect(shownScore({ kind: "main", score: { value: 25, ranked: false } })).toBe("25.0");
    const card = { slug: "s", company: "Sample", title: "Acceptable Use Policy", status: "done", industry: "Other", awaiting_check: false, doc_type: "terms", read_at: "2026-12-28T00:00:00Z", effective_on: null };
    expect(shareOf({ ...card, kind: "rules", points: pts(["C", "N", "X", "X", "X", "X", "X", "X"]) })).toBeNull();
    expect(shareOf({ ...card, kind: "rules", points: pts(["C", "N", "R", "CC", "X", "X", "X", "X"]) })).not.toBeNull();
    expect(shareOf({ ...card, kind: "main", points: pts(["C", "N", "X", "X", "X", "X", "X", "X"]) })).not.toBeNull();
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain("const noNumber = !isMain(doc) && !s.ranked;");
    expect(page).toContain("{ADDS_TO.tooFew}");
    // Pin moved 29 Dec 2026 (the reviewer, the CMO's pass): the card's words, so the card and the page agree.
    expect(ADDS_TO.tooFew).toBe("Not enough found to rank.");
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).not.toContain("<strong className=\"num\">{d.score.value.toFixed(1)}</strong>");
  });

  it("names every document by its own title, so neither a company's other terms nor one service pass for all its terms", () => {
    // Moved pin (29 Dec 2026): a main document now shows its own title too, not "Terms of service".
    expect(docName({ title: "Supplemental Terms of Service", doc_type: "terms" })).toBe("Supplemental Terms of Service");
    expect(docName({ title: "Media Services Terms and Conditions", doc_type: "terms" })).toBe("Media Services Terms and Conditions");
    expect(docName({ title: "  Terms of\n Service ", doc_type: "terms" })).toBe("Terms of Service");
    expect(docName({ title: "   ", doc_type: "terms" })).toBe("Terms of service");
    expect(docName({ title: null, doc_type: "privacy" })).toBe("Privacy policy");
    expect(docName({ company: "Fruit Media Services", title: "Media Services Terms and Conditions", doc_type: "terms" })).toBe("Terms and Conditions");
    // The document's own page names it the same way, in its heading and its list of extra documents.
    const docPage = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(docPage).toContain("{docName({ company: doc.company, title: doc.title, doc_type: type })}");
    expect(docPage).toContain("<Link href={`/d/${d.slug}`}>{docName(d)}</Link>");
    // The region follows the name, unless the name already says it.
    expect(withRegion("Terms of Service", "Singapore")).toBe("Terms of Service, Singapore");
    expect(withRegion("Terms of Service (Singapore)", "Singapore")).toBe("Terms of Service (Singapore)");
    expect(withRegion("Privacy Policy", null)).toBe("Privacy Policy");
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).not.toMatch(/kindWords\(d\.doc_type\), d\.applies_to/);
    expect(home).not.toMatch(/line: `\$\{flagsOf\(d\.applies_to\)\.length \? kindWords/);
    expect(readFileSync("app/d/[slug]/card/route.tsx", "utf8")).toContain("kind: docName(doc)");
    // Every document its text names, linked only when we hold it.
    const shown = readFileSync("lib/sub-shown.ts", "utf8");
    expect(shown).toContain("const label = m.doc ? labelOf(m.doc) : m.name;");
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain("{d.slug ? <Link href={`/d/${d.slug}`}>{d.label}</Link> : d.label}");
  });

  it("says so on the method page", () => {
    expect(METHOD_SCOPE).toContain("Extra terms rank if they answer 4 points themselves.");
    expect(METHOD_SCOPE.join(" ")).not.toMatch(/main terms and privacy policy|not ranked/);
    expect(readFileSync("app/method/page.tsx", "utf8")).toContain("A main document needs {MIN_TO_RANK} marked points to be ranked.");
  });
});
