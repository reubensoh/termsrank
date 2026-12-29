import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The What's new log (29 Dec 2026) is public and read each morning for things to post about. It says what changed on
// the site, in the past tense, with no plans, no company's score, no private numbers and the site's own word rules.
const log = readFileSync("CHANGELOG.md", "utf8");
const entries = log.split("\n").filter((l) => /^- \*\*/.test(l) || /^ {2}\S/.test(l)).join(" ");

describe("CHANGELOG.md", () => {
  it("dates each day in full, newest first", () => {
    const days = [...log.matchAll(/^## (\d{1,2} [A-Z][a-z]+ \d{4})$/gm)].map((m) => Date.parse(m[1]));
    expect(days.length).toBeGreaterThan(0);
    expect(days.every((d) => !Number.isNaN(d))).toBe(true);
    expect([...days].sort((a, b) => b - a)).toEqual(days);
  });

  it("uses no dash and none of the banned words", () => {
    expect(log).not.toMatch(/[—–]/);
    expect(log).not.toMatch(/\b(worst|bad|dangerous|red flag|avoid|unsafe|safe|trust|badge|seal|certified|approved|verified|meets the standard)\b/i);
    expect(log).not.toMatch(/\b(accurate|expert|reviewed|legal team|yet|person|with AI|powered|assisted)\b/i);
    // Nothing about the law at all: "law", "lawful" and the like.
    expect(log).not.toMatch(/\blaw/i);
  });

  it("talks about what changed, never plans", () => {
    expect(entries).not.toMatch(/\b(will|soon|sooner|coming|upcoming|plan|planned|next week|next month)\b/i);
  });

  it("names no score or place for a company, and no private number", () => {
    expect(entries).not.toMatch(/\b\d{1,3}(\.\d)? ?(points?|out of 100)\b|\bplace\b|\branked \d|\bviews?\b|\bmembers?\b|\$|US\$|S\$/i);
  });

  it("links only to our own site", () => {
    const links = [...log.matchAll(/https?:\/\/[^\s)]+/g)].map((m) => m[0]);
    expect(links.every((l) => l.startsWith("https://termsrank.com"))).toBe(true);
  });
});
