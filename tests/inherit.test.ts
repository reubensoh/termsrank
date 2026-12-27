import { describe, expect, it } from "vitest";
import { leansOn, preview, type WithPoints } from "@/lib/inherit";
import type { Label } from "@/lib/questions";

// Made up companies only. The admins' preview of an add-on with the documents it names (the PO, 27 Dec 2026).
const labels = (s: string) => s.split(" ").map((label, i) => ({ n: i + 1, label: label as Label }));
const doc = (company: string, points: string, over: Partial<WithPoints> = {}): WithPoints => ({
  slug: `${company}-${over.title ?? "terms"}`.toLowerCase().replace(/\s+/g, "-"),
  company,
  parent: null,
  parent_by: "reader",
  title: "Terms of Service",
  doc_type: "terms",
  status: "done",
  industry: "Social media",
  awaiting_check: false,
  kind: "main",
  points: labels(points),
  ...over,
});
const addOn = (company: string, points: string, names: string[], over: Partial<WithPoints> = {}) =>
  doc(company, points, { industry: "Held", held_from: "AI tools", kind: "add_on", kind_by: "reader", title: "Supplemental Terms", other_docs: names.map((name) => ({ name })), ...over });

const social = doc("Socialco", "N N R C CC N R N", { parent: "Bigco" });
const ai = addOn("Bigco AI", "R N R CC N N N N", ["Bigco Terms of Service"], { title: "Bigco AIs Terms of Service", parent: "Bigco" });
const muse = addOn("Museco", "R N R X N R R R", ["Bigco Terms of Service", "Bigco AI Terms of Service", "Museco Privacy Policy"], { parent: "Bigco" });
const privacy = doc("Socialco", "C C C C X X X X", { doc_type: "privacy", title: "Privacy Policy", parent: "Bigco" });

describe("the documents an add-on leans on", () => {
  it("asks another add-on before a main document, and only documents of its own kind", () => {
    expect(leansOn(muse, [social, ai, muse, privacy])).toEqual([ai, social]);
  });

  it("goes two steps at most, never in a loop", () => {
    const a = addOn("Aco", "X X X X X X X X", ["Bco Supplemental Terms"]);
    const b = addOn("Bco", "X X X X X X X X", ["Cco Supplemental Terms", "Aco Supplemental Terms"]);
    const c = addOn("Cco", "X X X X X X X X", ["Dco Terms of Service"]);
    const d = doc("Dco", "C C C C C C C C");
    expect(leansOn(a, [a, b, c, d])).toEqual([b, c]);
  });

  it("never leans on a document the public cannot read", () => {
    const waiting = doc("Socialco", "C C C C C C C C", { parent: "Bigco", awaiting_check: true });
    expect(leansOn(muse, [waiting, muse])).toEqual([]);
  });
});

describe("the preview", () => {
  const p = preview(muse, [social, ai, muse, privacy]);

  it("keeps every label the add-on found, and fills a point it left unsaid from the first that said it", () => {
    expect(p.points.map((x) => x.label).join(" ")).toBe("R N R CC N R R R");
    expect(p.points[3].from).toBe(ai);
    expect(p.points.filter((x) => x.from).map((x) => x.n)).toEqual([4]);
  });

  it("scores the add-on alone and filled, by the usual rule", () => {
    expect(p.alone.found).toBe(7);
    expect(p.filled.found).toBe(8);
    expect(p.filled.value).toBeGreaterThan(p.alone.value);
  });

  it("lists the points where a named document gives a different label, for a person to read", () => {
    expect(p.differs).toEqual([1, 5, 6, 7, 8]);
  });

  it("leaves a point unsaid when nothing it names says it", () => {
    const lone = addOn("Loneco", "X X X X X X X X", ["Loneco Privacy Policy"]);
    const q = preview(lone, [lone]);
    expect(q.points.every((x) => x.label === "X" && !x.from)).toBe(true);
    expect(q.filled.value).toBe(q.alone.value);
  });
});

describe("the preview's words", () => {
  it("are ten words or fewer before any names, with no dashes", async () => {
    const { ADMIN_PREVIEW } = await import("@/lib/copy");
    for (const line of [ADMIN_PREVIEW.summary("10.0", "12.5"), ADMIN_PREVIEW.note, ADMIN_PREVIEW.own, ADMIN_PREVIEW.differs("1, 5")]) {
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(line).not.toMatch(/[–—]| - /);
    }
  });
});
