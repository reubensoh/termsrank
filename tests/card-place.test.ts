import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rankedOn } from "@/lib/copy";

// The place on a share card carries its own day, and the picture's address changes with it (legal, 28 Dec 2026).
describe("a share card's place", () => {
  it("says the day it was true", () => {
    // Pin moved 28 Dec 2026, the PO's words: was "29th of 55 consumer terms of service. Where it stood on {date}."
    expect(rankedOn("29th", 55, "consumer-terms", "28 December 2026")).toBe("Ranked 29th of 55 consumer terms of service on 28 December 2026.");
  });

  it("is in the picture's address, and never on a replaced or future version", () => {
    expect(readFileSync("app/d/[slug]/page.tsx", "utf8")).toContain("url: place ? `${share.card}-${place.key}` : share.card");
    expect(readFileSync("lib/card-place.ts", "utf8")).toContain("if (replaced || isUpcoming(doc)) return null;");
  });
});
