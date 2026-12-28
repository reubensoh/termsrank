import { describe, expect, it } from "vitest";
import { ADDS_TO, CARD_TOO_FEW, METHOD_AI, METHOD_TWICE, NOT_READ } from "@/lib/copy";

// The reviewer's copy notes from the live site, after the CMO's pass (29 Dec 2026).
describe("one idea, one set of words", () => {
  it("gives one idea one name: the home section's words on /not-read", () => {
    expect(NOT_READ.title).toBe("Pages we can't read");
    expect(NOT_READ.link).toBe("Pages we can't read");
    expect(NOT_READ.cols.reason).toBe("Why we can't read it");
  });
  it("says the month once under the Checked column", () => {
    expect(NOT_READ.cols.checked).toBe("Checked");
    expect(NOT_READ.checked("December 2026")).toBe("December 2026");
  });
  it("says the same of an unranked document on its card and its page", () => {
    expect(ADDS_TO.tooFew).toBe(CARD_TOO_FEW);
  });
  it("names AI once on /method's reading lines", () => {
    expect(METHOD_AI).toBe("An AI model, Claude, made by Anthropic, reads each document.");
    expect(METHOD_TWICE.slice(0, 2).join(" ")).not.toMatch(/\bAI\b/);
    // Claude by name, never "it", which could mean Anthropic or the document.
    expect(METHOD_TWICE.slice(0, 2)).toEqual(["Claude reads each one at least twice.", "If two readings differ, Claude reads a third time."]);
  });
});
