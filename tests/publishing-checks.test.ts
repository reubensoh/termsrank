import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HUBS, siteLinksTo } from "@/lib/site-links";

// Made up sites on .test hosts. Nothing is fetched: a fake opens the pages. The PO, 27 Dec 2026.
const a = (href: string, text = "link") => `<a href="${href}">${text}</a>`;
const site = (pages: Record<string, string>, opened: string[] = []) =>
  (async (raw: string) => {
    opened.push(raw);
    const html = pages[raw];
    if (html === undefined) throw new Error("refused");
    return { url: new URL(raw), type: "text/html", html };
  }) as never;

describe("whether a site links to a page itself", () => {
  it("says yes when the home page links to it, with or without www", async () => {
    const open = site({ "https://shop.test/": a("https://www.shop.test/terms/", "Terms") });
    expect(await siteLinksTo("https://shop.test/terms", open)).toBe(true);
  });

  it("says yes when a legal page the home page links to links to it", async () => {
    const open = site({
      "https://shop.test/": a("/legal", "Legal"),
      "https://shop.test/legal": a("/legal/media-terms", "Media services terms"),
    });
    expect(await siteLinksTo("https://shop.test/legal/media-terms", open)).toBe(true);
  });

  it("says no for a page nobody on the site links to, such as a forum post", async () => {
    const open = site({ "https://shop.test/": a("/terms", "Terms") + a("/forum", "Community") });
    expect(await siteLinksTo("https://forum.shop.test/thread/1", open)).toBe(false);
  });

  it("says no when the home page refuses us, or on a host where anyone can publish", async () => {
    expect(await siteLinksTo("https://shop.test/terms", site({}))).toBe(false);
    expect(await siteLinksTo("https://docs.google.com/document/d/1", site({}))).toBe(false);
  });

  it("ignores links to other sites, and opens only a few legal pages", async () => {
    const opened: string[] = [];
    const many = Array.from({ length: 10 }, (_, i) => a(`/policies/${i}`, "Policies")).join("");
    const open = site({ "https://shop.test/": a("https://elsewhere.test/terms", "Terms") + many }, opened);
    expect(await siteLinksTo("https://elsewhere.test/terms", open)).toBe(false);
    expect(await siteLinksTo("https://shop.test/hidden", open)).toBe(false);
    expect(opened.filter((u) => u.includes("/policies/"))).toHaveLength(HUBS);
  });
});

describe("a paste (the database)", () => {
  const sql = readFileSync("supabase/migrations/20261227030000_paste_owner.sql", "utf8");
  const paste = sql.slice(sql.indexOf("function public.start_paste"), sql.indexOf("function public.member_used"));

  it("never moves the document to whoever pasted it, and counts the reading against them by their key", () => {
    expect(paste).not.toMatch(/created_by\s*=\s*p_viewer,/);
    expect(paste).toContain("paste_count = paste_count + 1, member_key = p_key");
  });

  it("counts a person's readings by their key, or by their account for links made before keys", () => {
    expect(sql.match(/\(member_key = p_key or \(member_key is null and created_by = p_viewer\)\)/g)).toHaveLength(3);
    expect(sql).toContain("((p_key is not null and member_key = p_key) or (member_key is null and created_by = p_viewer))");
    expect(sql).toMatch(/^begin;$/m);
    expect(sql).toMatch(/^commit;$/m);
  });
});
