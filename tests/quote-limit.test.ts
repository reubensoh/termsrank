import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QUOTE_MAX_WORDS, withinLimit } from "@/lib/quote-limit";

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

describe("one quote limit for every check (the PO, 28 Dec 2026)", () => {
  it("is 80 words", () => {
    expect(QUOTE_MAX_WORDS).toBe(80);
    expect(withinLimit(words(67))).toBe(true);
    expect(withinLimit(words(80))).toBe(true);
    expect(withinLimit(words(81))).toBe(false);
  });

  it("is the only limit: no check counts words against a number of its own", () => {
    for (const f of ["lib/reading.ts", "lib/bundle.ts", "lib/region.ts", "lib/sub-documents.ts"]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain("withinLimit(");
      expect(src).not.toMatch(/split\(\/\\s\+\/\)\.length\s*<=/);
    }
  });

  it("leaves the reader's instructions at 60 words", () => {
    expect(readFileSync("lib/instructions.ts", "utf8")).toContain("at most 60 words. Do not stitch separate passages together");
    expect(readFileSync("lib/region.ts", "utf8")).toContain("copy that sentence exactly as quote, at most 60 words.");
  });
});
