import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The security audit, 27 Dec 2026: a live database feed sends every column of a changed row, so none is used.
describe("no live database feed", () => {
  it("the site subscribes to no feed", () => {
    const src = readFileSync("app/_ui/live.tsx", "utf8");
    expect(src).not.toMatch(/postgres_changes|\.channel\(|supabase/);
  });

  it("the documents table leaves the feed, and no later file adds it back", () => {
    const files = readdirSync("supabase/migrations").sort();
    const drop = files.findIndex((f) => /alter publication supabase_realtime drop table public\.documents/.test(readFileSync(`supabase/migrations/${f}`, "utf8")));
    expect(drop).toBeGreaterThan(-1);
    for (const f of files.slice(drop + 1)) expect(readFileSync(`supabase/migrations/${f}`, "utf8")).not.toMatch(/supabase_realtime add/);
  });
});
