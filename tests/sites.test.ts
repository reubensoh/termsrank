import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { knownName, nameFitsSite, nameForLink, sameName, siteNames, siteOf } from "@/lib/sites";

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

// One site can hold several services, and a new name for one must never pass to another (the PO, 30 Dec 2026).
describe("the name a member's link takes", () => {
  const doc = (url: string, company: string, read_at = "2026-12-01") => ({ url, company, status: "done", awaiting_check: false, read_at });
  const site = [
    doc("https://fruit.test/legal/media/terms", "Fruit Media Services", "2026-12-29"),
    doc("https://policies.fruit.test/privacy", "Fruit", "2026-12-20"),
    doc("https://play.fruit.test/terms", "Fruit Play", "2026-12-25"),
    doc("https://fruit.test/old", "Fruit Ltd", "2026-12-10"),
  ];

  it("lists every name the site carries, newest first, each once", () => {
    expect(siteNames("https://help.fruit.test/x", site)).toEqual(["Fruit Media Services", "Fruit Play", "Fruit"]);
    expect(knownName("https://help.fruit.test/x", site)).toBe("Fruit Media Services");
  });

  it("treats a name with a company ending as the same name", () => {
    expect(sameName("Shop Pte. Ltd.", "Shop")).toBe(true);
    expect(sameName("Shop, Inc.", "shop")).toBe(true);
    expect(sameName("Shop Play", "Shop")).toBe(false);
    expect(sameName("", "")).toBe(false);
  });

  it("takes the name a person gave the site when the reader found the same one", () => {
    expect(nameForLink("Fruit Inc.", "https://fruit.test/privacy", site)).toEqual({ company: "Fruit", held: null, names: ["Fruit Media Services", "Fruit Play", "Fruit"] });
    expect(nameForLink("Fruit Play", "https://fruit.test/play-privacy", site).company).toBe("Fruit Play");
  });

  it("never passes the site's newest name to another page: a different name waits for a person", () => {
    const only = [doc("https://fruit.test/legal/media/terms", "Fruit Media Services")];
    expect(nameForLink("Fruit", "https://fruit.test/privacy", only)).toEqual({ company: "Fruit", held: "other", names: ["Fruit Media Services"] });
    expect(nameForLink("Fruit Cloud", "https://fruit.test/cloud/terms", site).held).toBe("other");
  });

  it("keeps the old rule for a site nobody has published", () => {
    expect(nameForLink("Shop", "https://shop.test/terms", site)).toEqual({ company: "Shop", held: null, names: [] });
    expect(nameForLink("Big Brand", "https://shop.test/terms", site)).toEqual({ company: "Big Brand", held: "name", names: [] });
  });

  it("is what the reading uses for a member's link", () => {
    const run = readFileSync("lib/run-reading.ts", "utf8");
    expect(run).toContain("const named = nameForLink(company, url, published ?? []);");
    expect(run).toContain("if (named.held) awaiting = true;");
    expect(run).not.toContain("if (known) company = known;");
  });
});
