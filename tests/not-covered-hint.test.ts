import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answersHeading, CARD_TOO_FEW } from "@/lib/copy";
import { applies, labelWords, notCovered, score } from "@/lib/questions";

const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
const home = readFileSync("app/page.tsx", "utf8");

describe("a point this kind of document rarely answers (28 Dec 2026)", () => {
  it("shows the same label as any point not found", () => {
    expect(applies("terms", 2, "X")).toBe(false);
    expect(labelWords("X", 2)).toBe("We didn't find it");
    expect(page).toContain('<span className="l">{labelWords(p.label, p.n)}</span>');
    expect(page).not.toContain(": notCovered(type)}</span>");
  });

  it("adds a hint under the finding that names where the point usually sits", () => {
    expect(notCovered("terms")).toBe("Privacy policies usually cover this.");
    expect(notCovered("privacy")).toBe("Terms of service usually cover this.");
    expect(page).toContain("{!counts && p.label !== \"U\" && <> {notCovered(type)}</>}");
  });
});

describe("a document that shows no number (28 Dec 2026)", () => {
  // SMU's website terms: three points answered, the rest not found. Not a main document, so it does not rank.
  const pts = [
    { n: 1, label: "X" }, { n: 2, label: "X" }, { n: 3, label: "R" }, { n: 4, label: "X" },
    { n: 5, label: "R" }, { n: 6, label: "X" }, { n: 7, label: "N" }, { n: 8, label: "X" },
  ] as const;
  const s = score("terms", [...pts], undefined, false);

  it("heads its points with what it answers, not a score", () => {
    expect(s.ranked).toBe(false);
    expect(s.found).toBe(3);
    expect(answersHeading(s.found)).toBe("It answers 3 of 8 points");
    expect(page).toContain("{noNumber ? answersHeading(s.found) : pointsHeading(s.applying)}");
  });

  it("says why on every card row with no number (Recently read, Most read, Trending)", () => {
    expect(CARD_TOO_FEW).toBe("Too few points to rank.");
    expect(home.match(/<span className="few">\{CARD_TOO_FEW\}<\/span>/g)?.length).toBe(3);
  });
});
