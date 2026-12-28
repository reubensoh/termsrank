import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placeOn } from "@/lib/copy";

// The place on a share card carries its own day, and the picture's address changes with it (legal, 28 Dec 2026).
describe("a share card's place", () => {
  it("says the day it was true", () => {
    expect(placeOn("28 December 2026")).toBe("Where it stood on 28 December 2026.");
  });

  it("is in the picture's address, and never on a replaced or future version", () => {
    expect(readFileSync("app/d/[slug]/page.tsx", "utf8")).toContain("url: place ? `${share.card}-${place.key}` : share.card");
    expect(readFileSync("lib/card-place.ts", "utf8")).toContain("if (replaced || isUpcoming(doc)) return null;");
  });
});
