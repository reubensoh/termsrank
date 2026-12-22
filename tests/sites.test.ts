import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { knownName, nameFitsSite, siteOf } from "@/lib/sites";

// Made up names and .test hosts, with a few real shared hosts, which are where the rule matters.
describe("the site a page belongs to", () => {
  it("is the part of the address its owner registered", () => {
    expect(siteOf("https://legal.shop.test/terms")).toBe("shop.test");
    expect(siteOf("https://www.shop.co.uk/terms")).toBe("shop.co.uk");
    expect(siteOf("https://someone.github.io/terms")).toBe("someone.github.io");
  });

  it("is none where anyone can publish a page, or for a bare address", () => {
    for (const url of ["https://docs.google.com/document/d/1", "https://app.termly.io/document/1", "https://github.com/a/b", "https://a.notion.so/b", "http://127.0.0.1/terms"])
      expect(siteOf(url), url).toBeNull();
  });
});

describe("the name a person gave a site", () => {
  const doc = (url: string, company: string, more = {}) => ({ url, company, status: "done", awaiting_check: false, read_at: "2026-12-01", ...more });

  it("is the latest published reading's, from any page on the same site", () => {
    const docs = [doc("https://shop.test/privacy", "Shop", { read_at: "2026-12-01" }), doc("https://www.shop.test/terms", "Shop Ltd", { read_at: "2026-12-09" })];
    expect(knownName("https://help.shop.test/terms", docs)).toBe("Shop Ltd");
  });

  it("never comes from a reading still waiting, a failed one, another site, or a shared host", () => {
    const docs = [
      doc("https://shop.test/a", "Waiting", { awaiting_check: true }),
      doc("https://shop.test/b", "Failed", { status: "failed" }),
      doc("https://shopx.test/c", "Other"),
      doc("https://docs.google.com/document/d/1", "Someone"),
    ];
    expect(knownName("https://shop.test/terms", docs)).toBeNull();
    expect(knownName("https://docs.google.com/document/d/2", docs)).toBeNull();
  });
});

describe("where the rule applies", () => {
  it("to a link anyone but an admin adds", () => {
    expect(readFileSync("app/actions.ts", "utf8")).toContain("runReading(id, url.toString(), undefined, { named: !viewer.isAdmin })");
  });
});

describe("a name that is the site's own (22 Dec 2026)", () => {
  it("fits when the address spells the name, with or without the usual added words", () => {
    expect(nameFitsSite("Shop", "https://www.shop.test/terms")).toBe(true);
    expect(nameFitsSite("Shop Test", "https://shoptest.test/terms")).toBe(true);
    expect(nameFitsSite("Rezonate", "https://getrezonate.test/privacy")).toBe(true);
    expect(nameFitsSite("Notion", "https://notionhq.test/terms")).toBe(true);
    expect(nameFitsSite("Shop", "https://legal.shop.co.uk/terms")).toBe(true);
  });

  it("never fits a name the address only contains, another site's name, a short name, or a shared host", () => {
    expect(nameFitsSite("Shop", "https://shop-terms.test/terms")).toBe(false);
    expect(nameFitsSite("Shop", "https://other.test/terms")).toBe(false);
    expect(nameFitsSite("Go", "https://go.test/terms")).toBe(false);
    expect(nameFitsSite("Someone", "https://docs.google.com/document/d/1")).toBe(false);
  });
});
