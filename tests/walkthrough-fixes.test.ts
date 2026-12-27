import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The site walkthrough (28 Dec 2026): layout and screen reader fixes. No words change.
const css = readFileSync("app/globals.css", "utf8");

describe("walkthrough fixes", () => {
  it("the open row says each point's answer to a screen reader, not just the picture", () => {
    expect(readFileSync("app/_ui/board-rows.tsx", "utf8")).toContain('<span className="vh">: {labelWords(p.label, p.n)}</span>');
    expect(css).toContain(".vh { position: absolute; width: 1px; height: 1px;");
  });

  it("the not-read table stacks on a phone, each cell named, and never splits a word mid-way", () => {
    const page = readFileSync("app/not-read/page.tsx", "utf8");
    expect(page.match(/data-label=\{NOT_READ\.cols\./g)).toHaveLength(4);
    expect(css).toContain(".not-read-list td::before { content: attr(data-label);");
    expect(css).toContain("margin-top: 4px; overflow-wrap: anywhere; }");
  });

  it("keeps the footer down on short pages, and quotes below the question in size on a phone", () => {
    expect(css).toContain("body { min-height: 100vh; display: flex; flex-direction: column; }");
    expect(css).toContain(".quotes blockquote { font-size: 17px; } .quotes.lg blockquote { font-size: 19px; }");
  });

  it("gives the industry arrows a 44px tap target on a phone", () => {
    expect(css).toContain(".turn > * { min-width: 44px; min-height: 44px;");
  });
});
