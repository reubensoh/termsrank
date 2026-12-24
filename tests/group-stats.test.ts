import { describe, expect, it } from "vitest";
import { COMPARE_AT, SHOW_AT, groupStats, medianRange, medianRangeRank, sameMethod, type GroupRow } from "@/lib/group-stats";

// Made up scores only.
const rows = (scores: number[], version: string | null = "event-8", prefix = "d") =>
  scores.map((score, i): GroupRow => ({ document_id: `${prefix}${i}`, score, version, doc_type: i % 2 ? "privacy" : "terms" }));

describe("scores by group (the PO, 24 Dec 2026)", () => {
  it("shows a median from 5 documents, as the tables do, and a range and a ranking from 10", () => {
    expect(SHOW_AT).toBe(5);
    expect(COMPARE_AT).toBe(10);
  });

  it("finds the exact distribution-free 95% range for a median", () => {
    // Known ranks: n = 6 gives the lowest to the highest; n = 10, the 2nd to the 9th; n = 20, the 6th to the 15th.
    expect(medianRangeRank(6)).toBe(1);
    expect(medianRangeRank(10)).toBe(2);
    expect(medianRangeRank(20)).toBe(6);
    expect(medianRangeRank(100)).toBe(40);
    // Each holds the median at least 95 times in 100, and one rank closer would not.
    const below = (n: number, k: number) => {
      let p = 0;
      let c = 1;
      for (let x = 0; x < k; x++) {
        p += c / 2 ** n;
        c = (c * (n - x)) / (x + 1);
      }
      return p;
    };
    for (const n of [6, 10, 15, 20, 37, 100]) {
      const k = medianRangeRank(n);
      expect(1 - 2 * below(n, k)).toBeGreaterThanOrEqual(0.95);
      expect(1 - 2 * below(n, k + 1)).toBeLessThan(0.95);
    }
    expect(medianRange([10, 20, 30, 40, 50, 60, 70, 80, 90])).toBeNull();
    expect(medianRange([100, 90, 80, 70, 60, 50, 40, 30, 20, 10])).toEqual([20, 90]);
  });

  it("shows only the count under 5, and the median and average from 5", () => {
    const [small] = groupStats(rows([10, 20, 30, 40]), null, () => ["Small"]);
    expect(small).toMatchObject({ n: 4, median: null, average: null, range: null, change: null });
    const [five] = groupStats(rows([10, 20, 30, 40, 100]), null, () => ["Five"]);
    expect(five).toMatchObject({ n: 5, terms: 3, privacy: 2, median: 30, average: 40, range: null });
  });

  it("ranks only groups of 10 or more against each other, highest median first, then the rest", () => {
    const now = [...rows(Array(10).fill(40), "event-8", "a"), ...rows(Array(10).fill(60), "event-8", "b"), ...rows(Array(5).fill(90), "event-8", "c"), ...rows([100], "event-8", "e")];
    const stats = groupStats(now, null, (id) => [id[0] === "a" ? "Alpha" : id[0] === "b" ? "Bravo" : id[0] === "c" ? "Charlie" : "Echo"]);
    expect(stats.map((s) => s.name)).toEqual(["Bravo", "Alpha", "Charlie", "Echo"]);
  });

  it("puts a document in each group it belongs to", () => {
    const stats = groupStats(rows([10, 20, 30, 40, 50]), null, (id) => (id === "d0" ? ["Singapore", "Malaysia"] : ["Singapore"]));
    expect(stats.find((s) => s.name === "Singapore")?.n).toBe(5);
    expect(stats.find((s) => s.name === "Malaysia")?.n).toBe(1);
  });

  it("shows the median's move only when both days have 5 or more and the same instructions", () => {
    const then = rows([10, 20, 30, 40, 50]);
    const [moved] = groupStats(rows([20, 30, 40, 50, 60]), then, () => ["G"]);
    expect(moved).toMatchObject({ change: 10, methodChanged: false });
    const [few] = groupStats(rows([20, 30, 40, 50, 60]), rows([10, 20, 30, 40]), () => ["G"]);
    expect(few.change).toBeNull();
    const [reread] = groupStats(rows([20, 30, 40, 50, 60], "event-9"), then, () => ["G"]);
    expect(reread).toMatchObject({ change: null, methodChanged: true });
  });

  it("treats a document new on the later day as no change of method", () => {
    expect(sameMethod(rows([10]), [...rows([10]), { document_id: "new", score: 50, version: "event-9", doc_type: "terms" }])).toBe(true);
    expect(sameMethod(rows([10], "event-8"), rows([10], "event-9"))).toBe(false);
  });
});
