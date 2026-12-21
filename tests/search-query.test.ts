import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { searchQuery } from "@/lib/search-query";

describe("the search box (21 Dec 2026)", () => {
  it("tells a link from words, the same way on the server and in the box", () => {
    expect(searchQuery("https://shop.test/terms")).toEqual({ link: "https://shop.test/terms" });
    expect(searchQuery("  shop.test/terms ")).toEqual({ link: "https://shop.test/terms" });
    expect(searchQuery("shop.test")).toEqual({ link: "https://shop.test" });
    expect(searchQuery("  sample shop ")).toEqual({ words: "sample shop" });
    expect(searchQuery("")).toEqual({ words: "" });
    expect(readFileSync("app/actions.ts", "utf8")).toContain("searchQuery(");
    expect(readFileSync("app/_ui/search-form.tsx", "utf8")).toContain("searchQuery(");
  });

  it("sends words straight to the tables, and leaves a link to the server", () => {
    const box = readFileSync("app/_ui/search-form.tsx", "utf8");
    expect(box).toContain('if ("link" in asked) return;');
    expect(box).toContain('router.push(asked.words ? `/?q=${encodeURIComponent(asked.words)}` : "/");');
  });

  it("asks who is asking once per page, and asks the database things at once", () => {
    expect(readFileSync("lib/supabase/server.ts", "utf8")).toContain("export const getViewer = cache(async () => {");
    expect(readFileSync("lib/league.ts", "utf8")).toContain("const [viewer, { data }] = await Promise.all([");
    expect(readFileSync("lib/allowance.ts", "utf8")).toContain("await Promise.all([");
  });
});
