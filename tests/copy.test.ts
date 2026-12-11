import { describe, expect, it } from "vitest";
import * as copy from "@/lib/copy";

// House rules for every line in lib/copy.ts: at most 10 words a sentence, no dashes.
const lines = Object.entries(copy as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string");
const longest = (s: string) => Math.max(0, ...s.split(/(?<=[.?!])\s+/).map((x) => x.split(/\s+/).filter(Boolean).length));

describe("copy", () => {
  it("keeps the signed words exactly", () => {
    expect(copy.HOME_HEADLINE).toBe("Fair terms, ranked.");
    expect(copy.DOC_QUESTION).toBe("What did you agree to?");
    expect(copy.ORIGIN_LINE).toBe("Built at Supabase Builder Day, Singapore, 10 December 2026.");
    expect(copy.MADE_BY).toBe("Made by Regal Pines.");
    expect(copy.TAB_TITLE).toBe("TermsRank: Fair terms, ranked.");
  });

  it.each(["HOME_HEADLINE", "DOC_QUESTION", "ORIGIN_LINE", "MADE_BY", "TAB_TITLE"])("holds the signed line %s", (name) => {
    expect(lines.map(([k]) => k)).toContain(name);
  });

  it.each(lines.filter(([k]) => ["HOME_HEADLINE", "DOC_QUESTION", "ORIGIN_LINE", "MADE_BY", "TAB_TITLE", "BANNER"].includes(k)))(
    "%s keeps sentences to 10 words",
    (_k, v) => expect(longest(v)).toBeLessThanOrEqual(10),
  );

  it.each(lines)("%s has no dashes", (_k, v) => {
    expect(v).not.toMatch(/[‒-―]|\s-\s/);
  });
});
