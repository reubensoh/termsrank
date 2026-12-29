import { describe, expect, it } from "vitest";
import { settle, splits, type ReadPoint } from "@/lib/settle";
import { applies, labelWords, score, type Label } from "@/lib/questions";
import { METHOD_TWICE, UNSTEADY } from "@/lib/copy";

// Made up readings only.
const read = (labels: Label[]): ReadPoint[] =>
  labels.map((label, i) => ({ n: i + 1, label, finding: `It says reading ${label}.`, quotes: label === "X" ? [] : [{ text: `Quote ${label}.`, section: "" }] }));

describe("settling readings (the PO, 25 Dec 2026)", () => {
  it("shows the label two readings agree on", () => {
    const a = read(["C", "N", "R", "X", "X", "X", "X", "X"]);
    expect(splits(a, a)).toEqual([]);
    expect(settle([a, a]).map((p) => p.label)).toEqual(["C", "N", "R", "X", "X", "X", "X", "X"]);
  });

  it("never settles two readings that differ: a third is needed", () => {
    const a = read(["C", "N", "R", "X", "X", "X", "X", "X"]);
    const b = read(["C", "N", "CC", "X", "X", "X", "X", "X"]);
    expect(splits(a, b)).toEqual([3]);
    expect(() => settle([a, b])).toThrow();
  });

  it("takes the majority of three, with the finding and quotes of a reading that gave it, never the odd one out", () => {
    const a = read(["R", "X", "X", "X", "X", "X", "X", "X"]);
    const b = read(["CC", "X", "X", "X", "X", "X", "X", "X"]);
    b[0] = { ...b[0], finding: "It says the second reading's words." };
    const c = read(["CC", "X", "X", "X", "X", "X", "X", "X"]);
    const p = settle([a, b, c])[0];
    expect(p).toMatchObject({ label: "CC", finding: "It says the second reading's words.", quotes: [{ text: "Quote CC." }], from: 1 });
  });

  it("marks a point unsteady when all three differ, with no finding and no quote", () => {
    const p = settle([read(["N"]), read(["R"]), read(["CC"])])[0];
    expect(p).toEqual({ n: 1, label: "U", finding: "", quotes: [], from: null });
  });
});

describe("an unsteady point", () => {
  it("is left out of the score and of the points found", () => {
    const steady = score("privacy", [{ n: 1, label: "C" }, { n: 2, label: "R" }, { n: 3, label: "N" }, { n: 4, label: "CC" }]);
    const one = score("privacy", [{ n: 1, label: "C" }, { n: 2, label: "R" }, { n: 3, label: "U" }, { n: 4, label: "CC" }]);
    expect(applies("privacy", 3, "U")).toBe(false);
    expect(one.applying).toBe(3);
    expect(one.found).toBe(3);
    expect(one.value).toBeCloseTo((1 + 0 + 0.75) / 3 * 100, 1);
    expect(steady.applying).toBe(4);
  });

  it("says so in the signed words, and the method page says how readings are settled", () => {
    expect(UNSTEADY).toBe("Our readings did not agree on this point. It is not scored yet.");
    expect(labelWords("U", 3)).toBe(UNSTEADY);
    // Pin moved 28 Dec 2026 (the site walkthrough): where the third reading comes from.
    // Pin moved 29 Dec 2026 (the reviewer, the CMO's pass): AI named once, by METHOD_AI just before these lines; then Claude by name.
    expect(METHOD_TWICE.join(" ")).toBe("Claude reads each one at least twice. If two readings differ, Claude reads a third time. A label shows only where two readings agree. If all three differ, that point is not scored.");
  });
});
