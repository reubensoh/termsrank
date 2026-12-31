import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METHOD_SCOPE, NOT_FOUND } from "@/lib/copy";

// The reviewer's walk through the live site, 29 Dec 2026: what we fixed, pinned.
const css = readFileSync("app/globals.css", "utf8");
const phone = (rule: string) => new RegExp(`@media \\(max-width: 640px\\) \\{[^@]*${rule.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

describe("the reviewer's fixes", () => {
  it("names a missing page in its tab, for any address and for a document address we hold nothing at", () => {
    expect(NOT_FOUND.title).toBe("Page not found");
    expect(readFileSync("app/not-found.tsx", "utf8")).toContain("export const metadata: Metadata = { title: NOT_FOUND.title };");
    const doc = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(doc).toContain('if (!held) return { title: NOT_FOUND.title, robots: { index: false } };');
  });

  it("calls the home page's company table by its name on /method", () => {
    // Pin moved 1 Jan 2027: the company board replaced the By company table.
    expect(METHOD_SCOPE).toContain("So does the company board.");
    expect(METHOD_SCOPE.join(" ")).not.toContain("Parent companies");
  });

  it("sets an open row's eight points four to a line, two on a phone, one on the narrowest", () => {
    expect(css).toContain(".det-points .strip { grid-template-columns: repeat(4, minmax(0, 1fr)); }");
    expect(css).toContain("@media (max-width: 640px) { .det-points .strip { grid-template-columns: repeat(2, minmax(0, 1fr)); } }");
    expect(css).toContain("@media (max-width: 340px) { .det-points .strip { grid-template-columns: minmax(0, 1fr); } }");
    // The old auto-fill rule let point 8 wrap alone.
    expect(css).not.toContain("repeat(auto-fill, minmax(104px, 1fr))");
  });

  it("gives small links on a phone a finger-sized target, and the mission's paragraphs a left edge", () => {
    // The target stops at the header cell's 9px foot, so it never covers the first row under the sticky header.
    expect(css).toMatch(phone(".board th .sort { display: inline-block; padding: 14px 0 9px; margin: -14px 0 -9px; }"));
    expect(css).toMatch(phone(".board th { height: 46px; padding-bottom: 9px;"));
    expect(css).toMatch(phone(".form p.small > a { display: inline-block; padding: 6px 0; margin: -6px 0; }"));
    // The serif aim and close keep the centre, under their centred rule.
    expect(css).toMatch(phone(".mission p:not(.aim):not(.close) { text-align: left; }"));
  });

  it("shows the industry audience line only when there is a choice", () => {
    expect(readFileSync("app/page.tsx", "utf8")).toContain("{iAudiences.length > 1 && (");
  });
});
