import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAROUSEL_TURN } from "@/lib/copy";

// Design calls from the site walkthrough (28 Dec 2026), after the CMO's picks.
describe("walkthrough design", () => {
  it("gives the carousels arrows under them on every screen, named for screen readers (the PO, 28 Dec 2026)", () => {
    const c = readFileSync("app/_ui/carousel.tsx", "utf8");
    expect(c).toContain("aria-label={`${label}: ${CAROUSEL_TURN.back}`}");
    expect(c).toContain("aria-label={`${label}: ${CAROUSEL_TURN.on}`}");
    expect(CAROUSEL_TURN).toEqual({ back: "back", on: "more" });
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".carousel-turn { margin: 8px 0 0; text-align: right; }");
    expect(css).not.toContain(".carousel-turn { display: none");
  });

  it("shows an audience in the industry switch only once it has an industry of three", () => {
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain("const iAudiences = AUDIENCES.filter((a) => a === iview.audience || KINDS.some((k) => hasThree(`${a}-${k}` as LeagueKey)));");
  });
});
