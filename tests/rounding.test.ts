import { describe, expect, it } from "vitest";
import { changeBetween, meanOfMeans, meanScore, medianScore } from "@/lib/rounding";
import { medianOf } from "@/lib/league";
import { parentTable } from "@/lib/parents";
import { groupStats } from "@/lib/group-stats";

// Made up scores only. Each pair below falls exactly on a half, where the old arithmetic in fractions of one rounded down.
describe("figures made from scores round an exact half up", () => {
  it("a median of two middle scores", () => {
    expect(((20.1 + 20.2) / 2).toFixed(1)).toBe("20.1"); // the old way
    expect(medianScore([20.1, 20.2])).toBe(20.2);
    expect(medianOf([20.2, 20.1, 50, 10])).toBe(20.2);
    expect(medianScore([30, 10, 20])).toBe(20);
    expect(medianScore([])).toBe(0);
  });

  it("an average", () => {
    expect(Math.round(((32.3 + 32.4) / 2) * 10) / 10).toBe(32.3); // the old way
    expect(meanScore([32.3, 32.4])).toBe(32.4);
    expect(meanScore([10, 20, 31])).toBe(20.3);
  });

  it("an average of averages, rounded once at the end", () => {
    // 20.2 and the average of 21.3 and 20.5 (20.9) make 20.55.
    expect(meanOfMeans([[20.2], [21.3, 20.5]])).toBe(20.6);
    expect(meanOfMeans([[10], [20, 30, 40]])).toBe(20);
    expect(meanOfMeans([])).toBe(0);
  });

  it("a change always matches the two figures shown", () => {
    expect(changeBetween(26.4, 26.1)).toBe(0.3);
    expect(changeBetween(20.2, 20.4)).toBe(-0.2);
  });

  it("the parent table uses it", () => {
    const d = (company: string, value: number, parent: string) => ({
      id: company, company, title: null, doc_type: "terms" as const, service_kind: null, score: { value, ranked: true }, parent,
    });
    const rows = parentTable([d("A1", 20.2, "Alpha"), d("A2", 21.3, "Alpha"), d("A2", 20.5, "Alpha"), d("B1", 10, "Beta"), d("B2", 20, "Beta"), d("C1", 5, "Gamma"), d("C2", 6, "Gamma")]);
    expect(rows.find((r) => r.company === "Alpha")!.score.value).toBe(20.6);
  });

  it("the group figures use it", () => {
    const rows = [32.3, 32.4, 10, 50, 60, 70].map((score, i) => ({ document_id: `d${i}`, score, version: "v", doc_type: "terms" }));
    const [g] = groupStats(rows, null, () => ["All"]);
    expect(g.average).toBe(meanScore([32.3, 32.4, 10, 50, 60, 70]));
    expect(g.median).toBe(41.2); // 32.4 and 50 make 41.2 exactly
    const pair = groupStats(rows.map((r, i) => ({ ...r, score: [20.1, 20.2, 10, 5, 30, 40][i] })), null, () => ["All"]);
    expect(pair[0].median).toBe(20.2); // 20.1 and 20.2 in the middle
  });
});
