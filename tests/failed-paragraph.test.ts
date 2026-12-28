import { describe, expect, it } from "vitest";
import { failedParagraph } from "@/lib/after-link";
import { AFTER_LINK } from "@/lib/copy";

const R = AFTER_LINK.failed.reasons;

// A failed link's words as one paragraph, in the CMO's order (29 Dec 2026): what happened, thanks, the next step.
describe("the couldn't-read paragraph (29 Dec 2026)", () => {
  it("ends on the next step, pointing to the paste box when one follows", () => {
    expect(failedParagraph(R.little, { thanks: true, pasteFollows: true })).toBe(
      "That page has very little text on it. Thanks for trying. This cost you nothing. Try the page that holds the full terms, or paste the text below.",
    );
  });

  it("keeps a reason's two sentences together without the thanks, and says nothing of a box that isn't there", () => {
    expect(failedParagraph(R.little, { thanks: false, pasteFollows: false })).toBe("That page has very little text on it. Try the page that holds the full terms.");
  });

  it("keeps a reason with no next step whole, with the thanks after it", () => {
    expect(failedParagraph(R.timeout, { thanks: true, pasteFollows: true })).toBe("The page took too long to answer. Try again later. Thanks for trying. This cost you nothing.");
  });

  it("puts why pasting helps at the top of the paste section, for members and admins", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain('{AFTER_LINK.failed.footer.join(" ")} {PASTE_OWN.how} {PASTE_OWN.who}');
    expect(page).toContain('{AFTER_LINK.failed.footer.join(" ")} {PASTE_OWN.how}\n');
    expect(page).not.toContain("<Lines lines={AFTER_LINK.failed.footer} />");
  });
});

describe("a site that kept us out, with the paste box below (Grace, 29 Dec 2026)", () => {
  it("says nothing above the box, whose opener already explains it", () => {
    for (const r of [R.robots, R.refused, R.wontOpen]) expect(failedParagraph(r, { thanks: true, pasteFollows: true })).toBe("");
  });

  it("still says why where no paste box follows", () => {
    expect(failedParagraph(R.robots, { thanks: false, pasteFollows: false })).toBe("This site asks machines not to read this page. We follow that.");
  });
});
