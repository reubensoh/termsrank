import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AFTER_LINK } from "@/lib/copy";
import { shortUrl, sourceHref } from "@/lib/show-url";

const page = readFileSync("app/d/[slug]/page.tsx", "utf8");

describe("the screen while a reading runs (the PO, 28 Dec 2026)", () => {
  it("says the PO's words", () => {
    expect(AFTER_LINK.reading.title).toBe("Reading the small print");
    expect(AFTER_LINK.reading.lines).toEqual([
      "We're taking a closer look at what you've been asked to agree to.",
      // Moved pin (30 Dec 2026, the CMO's pass): "here" dropped, as the screen now offers a way to leave.
      "It can take a few minutes. Your reading will be ready shortly.",
    ]);
    expect(AFTER_LINK.reading.lines.join(" ")).not.toMatch(/refresh/i);
  });

  it("shows the address without its https while reading, and links the full one", () => {
    expect(shortUrl("https://www.calm.com/terms")).toBe("www.calm.com/terms");
    expect(shortUrl("http://example.com/legal/")).toBe("example.com/legal");
    // Pin moved 29 Dec 2026: a failed link's address is its caption, under the title; a running one shows it short.
    expect(page).toContain('<p className="small caption">');
    expect(page).toContain("{shortUrl(doc.url)}");
    expect(page).toContain('<a href={doc.url} target="_blank" rel="noopener nofollow">');
  });
});

describe("the reading's title links the page we read (the PO, 28 Dec 2026)", () => {
  it("links from the title alone, with no address line and no site beside it (the PO, 28 Dec 2026)", () => {
    expect(page).not.toContain('className="src"');
    expect(page).not.toContain("domainOf(");
  });

  it("keeps the reading date beside the link on a replaced version", () => {
    expect(page).toContain("{replaced && <span className=\"site\"> · Read on {readOn}</span>}");
  });

  it("cleans the address it links, so a link found on a home page carries no tracking", () => {
    expect(sourceHref("https://www.calm.com/terms?utm_source=footer#top")).toBe("https://www.calm.com/terms");
    expect(sourceHref("not a url")).toBe("not a url");
    expect(page).toContain("const source = sourceHref(sourceOf(doc, all));");
    expect(page).toContain("<a href={sourceHref(url)}");
  });

  it("links only to the document itself, with no referrer trail kept", () => {
    expect(page).toMatch(/<p className="kind">\s*<a href=\{source\} rel="noopener nofollow" target="_blank">/);
  });
});
