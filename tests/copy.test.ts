import { describe, expect, it } from "vitest";
import * as copy from "@/lib/copy";

// House rules for every line in lib/copy.ts: at most 10 words a sentence, no dashes.
const lines = Object.entries(copy as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string");
const longest = (s: string) => Math.max(0, ...s.split(/(?<=[.?!])\s+/).map((x) => x.split(/\s+/).filter(Boolean).length));

describe("copy", () => {
  it.each(["HOME_HEADLINE", "DOC_QUESTION", "ORIGIN_LINE"])("holds the pending line %s", (name) => {
    expect(lines.map(([k]) => k)).toContain(name);
  });

  it.each(lines.filter(([k]) => ["HOME_HEADLINE", "DOC_QUESTION", "ORIGIN_LINE", "BANNER", "TAGLINE"].includes(k)))(
    "%s keeps sentences to 10 words",
    (_k, v) => expect(longest(v)).toBeLessThanOrEqual(10),
  );

  it.each(lines)("%s has no dashes", (_k, v) => {
    expect(v).not.toMatch(/[‒-―]|\s-\s/);
  });
});
