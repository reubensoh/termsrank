import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as copy from "@/lib/copy";
import { notCovered } from "@/lib/questions";

// The site walkthrough's words (28 Dec 2026), all PENDING the PO's signature.
describe("walkthrough words", () => {
  it("says what search found nothing for, in our voice", () => {
    expect(copy.searchNone("zxq")).toEqual(["We haven't read anything called “zxq” yet.", "Paste a link to its terms and we'll read it."]);
    expect(copy.LEAGUE_EMPTY).toEqual(["We haven't ranked any of these yet.", "Know one? Sign in and paste its link."]);
  });

  it("names leagues in full, and counts points one way", () => {
    expect(copy.rankedLine("3rd", 50, "consumer-terms")).toBe("3rd of 50 consumer terms of service.");
    expect(copy.industryEmpty("business-terms")).toBe("We show an industry once three of its terms are ranked.");
    expect(copy.scoredOn(7)).toBe(copy.pointsHeading(7));
  });

  it("says which kind of document covers a point", () => {
    expect(notCovered("terms")).toBe("Usually in the privacy policy, not the terms.");
    expect(notCovered("privacy")).toBe("Usually in the terms, not the privacy policy.");
  });

  it("has its own 404 and a skip link to the leaderboard", () => {
    expect(readFileSync("app/not-found.tsx", "utf8")).toContain("NOT_FOUND.back");
    const home = readFileSync("app/page.tsx", "utf8");
    expect(home).toContain('<a className="skip" href="#leaderboard">');
    expect(home).toContain('<section className="sec" id="leaderboard" tabIndex={-1}>');
  });

  it("folds the server's own words on /not-read, and tells a signed-out visitor how to paste", () => {
    expect(readFileSync("app/not-read/page.tsx", "utf8")).toContain("<summary>{SITE_SENT}</summary>");
    expect(readFileSync("app/d/[slug]/page.tsx", "utf8")).toContain("{failed && !viewer && why!.paste && doc.site_refused && !reservesText(doc) && readingsOn() && <Lines lines={AFTER_LINK.failed.signInPaste} />}");
  });

  it("says truly what the email is for", () => {
    for (const p of ["app/sign-in/page.tsx", "app/sign-up/page.tsx"]) expect(readFileSync(p, "utf8")).toContain("{EMAIL_USE}");
    expect(copy.EMAIL_USE).toBe("We use your email only for your account.");
  });
});
