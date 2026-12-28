import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clipped } from "../scripts/reread";
import { FINDING_MAX } from "@/lib/reading";

// Findings were cut at 500 characters, mid-word, on 34 documents (the PO, 28 Dec 2026).
describe("full findings", () => {
  it("keeps a finding up to 1,500 characters, in readings and bundles alike", () => {
    expect(FINDING_MAX).toBe(1500);
    expect(readFileSync("lib/bundle.ts", "utf8")).toContain("finding: clip(p.finding.trim(), FINDING_MAX)");
  });

  it("re-reads only documents with a finding the old cap cut", () => {
    expect(clipped({ points: [{ n: 7, label: "R", finding: "It says the cap is the greater of $100 or fees paid, excluded indirect and cons…" }] })).toBe(true);
    expect(clipped({ points: [{ n: 7, label: "R", finding: "It says the cap is $100." }, { n: 1, label: "X", finding: null }] })).toBe(false);
  });
});

describe("the clipped re-read's log (legal, 28 Dec 2026)", () => {
  const src = readFileSync("scripts/reread.ts", "utf8");
  it("skips a document under dispute, logs every moved mark, and lists cleared checks", () => {
    expect(src).toContain("const todo = rows.filter((d) => !leftOut(d.url) && !d.dispute_hold);");
    expect(src).toContain('${p.label === "R" ? " (moved to R: check by eye)" : ""}');
    expect(src).toContain("an Anthropic document: run the provider check on every label");
    expect(src).toContain("if (d.checked_at) console.log(");
  });
});
