import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Scripts run outside the site, where server-only can't load (28 Dec 2026). Their own tsconfig points it at Next's
// empty copy; the site's own tsconfig never does, so the guard still holds in every page and build.
describe("the scripts' tsconfig", () => {
  it("lets scripts load the database file, and leaves the site's guard alone", () => {
    const scripts = JSON.parse(readFileSync("scripts/tsconfig.json", "utf8"));
    expect(scripts.compilerOptions.paths["server-only"]).toEqual(["../node_modules/next/dist/compiled/server-only/empty.js"]);
    expect(JSON.parse(readFileSync("tsconfig.json", "utf8")).compilerOptions.paths["server-only"]).toBeUndefined();
    for (const s of ["scripts/read.ts", "scripts/reread.ts"]) expect(readFileSync(s, "utf8")).toContain("npx tsx --tsconfig scripts/tsconfig.json");
  });
});
