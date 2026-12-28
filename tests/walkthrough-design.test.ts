import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAROUSEL_TURN } from "@/lib/copy";

// Design calls from the site walkthrough (28 Dec 2026), after the CMO's picks.
describe("walkthrough design", () => {
  it("gives the carousels arrows for a mouse, named for screen readers", () => {
    const c = readFileSync("app/_ui/carousel.tsx", "utf8");
    expect(c).toContain("aria-label={`${label}: ${CAROUSEL_TURN.back}`}");
    expect(c).toContain("aria-label={`${label}: ${CAROUSEL_TURN.on}`}");
    expect(CAROUSEL_TURN).toEqual({ back: "back", on: "more" });
    expect(readFileSync("app/globals.css", "utf8")).toContain("@media (hover: hover) and (pointer: fine) { .carousel-turn { display: block; } }");
  });

  it("shows an audience in the industry switch only once it has an industry of three", () => {
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain("const iAudiences = AUDIENCES.filter((a) => a === iview.audience || KINDS.some((k) => hasThree(`${a}-${k}` as LeagueKey)));");
  });
});
