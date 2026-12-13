import { describe, expect, it } from "vitest";
import { MIN_TO_RANK, score, type DocType, type Label } from "@/lib/questions";

// The PO's ruling (11 Dec 2026): nothing is unranked. Every complete reading clears the minimum to rank,
// whatever its labels, so the pages carry no "unranked" state. This test walks every combination to prove it.
const LABELS: Label[] = ["C", "CC", "N", "R", "X"];

function* everyReading(): Generator<{ n: number; label: Label }[]> {
  for (let i = 0; i < LABELS.length ** 8; i++) {
    let rest = i;
    const points: { n: number; label: Label }[] = [];
    for (let n = 1; n <= 8; n++) {
      points.push({ n, label: LABELS[rest % LABELS.length] });
      rest = Math.floor(rest / LABELS.length);
    }
    yield points;
  }
}

describe("ranking", () => {
  it("keeps the minimum to rank at 4", () => {
    expect(MIN_TO_RANK).toBe(4);
  });

  it.each<DocType>(["terms", "privacy"])("ranks every complete %s reading, whatever its labels", (type) => {
    let unranked = 0;
    for (const points of everyReading()) if (!score(type, points).ranked) unranked++;
    expect(unranked).toBe(0);
  });
});
