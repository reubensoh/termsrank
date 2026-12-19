import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLARITY_CURVES, CLARITY_WEIGHTS, clarity, curve, isMeasures, measure, syllables, WORDS_PER_MINUTE } from "@/lib/clarity";
import * as copy from "@/lib/copy";

// Made up text only. These numbers are the old site's, as the PO signed them on 2 Dec 2026.
const measures = { words: 6000, sentences: 300, meanSentenceWords: 20, grade: 13, headings: 24, headingsPer1000: 4, definedTerms: 3, minutesToRead: 25.2 };

describe("the clarity formula", () => {
  it("keeps the old site's points, weights and reading speed", () => {
    expect(CLARITY_CURVES).toEqual({ grade: { best: 8, worst: 18 }, meanSentenceWords: { best: 15, worst: 35 }, minutesToRead: { best: 10, worst: 60 }, headingsPer1000: { best: 6, worst: 0 } });
    expect(CLARITY_WEIGHTS).toEqual({ grade: 2, meanSentenceWords: 1, minutesToRead: 1, headingsPer1000: 1, definedTerms: 0.5 });
    expect(WORDS_PER_MINUTE).toBe(238);
  });

  it("moves in a straight line between the two points, and stays inside them", () => {
    expect([curve(8, CLARITY_CURVES.grade), curve(13, CLARITY_CURVES.grade), curve(18, CLARITY_CURVES.grade), curve(30, CLARITY_CURVES.grade), curve(2, CLARITY_CURVES.grade)]).toEqual([100, 50, 0, 0, 100]);
    expect([curve(0, CLARITY_CURVES.headingsPer1000), curve(3, CLARITY_CURVES.headingsPer1000), curve(9, CLARITY_CURVES.headingsPer1000)]).toEqual([0, 50, 100]);
  });

  it("is the weighted average of the parts, out of 100", () => {
    expect(clarity(measures)).toEqual({ score: 65.8, parts: { grade: 50, meanSentenceWords: 75, minutesToRead: 70, headingsPer1000: 67, definedTerms: 100 } });
    expect(clarity({ ...measures, grade: 5, meanSentenceWords: 10, minutesToRead: 5, headingsPer1000: 8, definedTerms: 2 }).score).toBe(100);
    expect(clarity({ ...measures, grade: 25, meanSentenceWords: 50, minutesToRead: 90, headingsPer1000: 0, definedTerms: 0 }).score).toBe(0);
  });
});

describe("measuring a text", () => {
  it("counts syllables the usual way", () => {
    expect(["the", "table", "agreement", "liability", "used", "yes"].map(syllables)).toEqual([1, 2, 3, 4, 1, 1]);
  });

  it("counts words, sentences, headings and defined terms, and gives the same answer every time", () => {
    const text = '## Terms\nYou may use the service. We may close an account.\n## Ending\nThe "Service" means this site. You can leave at any time.';
    const m = measure(text);
    expect(m).toMatchObject({ words: 21, sentences: 4, headings: 2, definedTerms: 1 });
    expect(m.meanSentenceWords).toBe(5.3);
    expect(measure(text)).toEqual(m);
    expect(isMeasures(m)).toBe(true);
    expect(isMeasures({ words: 1 })).toBe(false);
    expect(isMeasures(null)).toBe(false);
  });

  it("never stalls on a long run of one character", () => {
    const started = performance.now();
    measure(`"${"A".repeat(500_000)}`);
    measure("(“".repeat(200_000));
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

describe("where clarity comes from", () => {
  it("is never the AI's number", () => {
    const run = readFileSync("lib/run-reading.ts", "utf8");
    expect(run).not.toContain("reading.clarity");
    expect(run).toContain("clarity: Math.round(clear.score)");
  });

  it("uses the old site's signed words", () => {
    expect(copy.CLARITY_METHOD_INTRO).toEqual(["Clarity says how clearly a document is written.", "We work it out in code, from the text alone.", "The AI plays no part in it."]);
    expect(copy.clarityWeightsLine(2, 0.5)).toBe("The reading grade counts twice. Defined terms count half. The others count once each.");
    expect(copy.CLARITY_METHOD_CURVE).toBe("Between those points, the score moves in a straight line.");
  });

  it("has its column added in a migration", () => {
    expect(readFileSync("supabase/migrations/20261219120000_clarity_measures.sql", "utf8")).toContain("add column if not exists clarity_measures jsonb");
  });
});
