import { describe, expect, it } from "vitest";
import { failureWords, heldAs, pasteClosed } from "@/lib/after-link";
import { AFTER_LINK, FIND_TERMS } from "@/lib/copy";
import { TDM_REFUSAL } from "@/lib/fetch-doc";
import { READINGS_OFF } from "@/lib/readings-switch";

// Every line a person reads after adding a link, signed by the PO on 27 Dec 2026.
const lines = (v: unknown): string[] =>
  typeof v === "string" ? [v] : typeof v === "function" ? lines((v as (s: string) => unknown)("Sample")) : Array.isArray(v) ? v.flatMap(lines) : v && typeof v === "object" ? Object.values(v).flatMap(lines) : [];

describe("the words after a link is added (signed 27 Dec 2026)", () => {
  it("are short, with no dashes and none of the words we never use", () => {
    const all = lines(AFTER_LINK);
    expect(all.length).toBeGreaterThan(40);
    // Signed longer by the PO, 28 Dec 2026 (the held box, and the reading screen, in the PO's own words).
    const signedLonger = new Set(["It seems this document isn't Sample's main terms or privacy policy.", "We cannot score this document alone and neither can this reading appear on the leaderboard.", "We're taking a closer look at what you've been asked to agree to.", "It can take a few minutes. Your reading will be ready here shortly.", "Before we publish it, we'll check that text against the company's own page.", "Before we publish this reading, we'll take a closer look at the page it came from."]);
    for (const line of all) {
      if (!signedLonger.has(line)) expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(10);
      expect(line, line).not.toMatch(/[—–]/);
      expect(line.toLowerCase(), line).not.toMatch(/\b(worst|bad|dangerous|red flag|avoid|unsafe|safe|trust|badge|seal|certified|approved|verified)\b/);
    }
  });

  it("give every reason the reader can fail with in the new words, old links included", () => {
    const R = AFTER_LINK.failed.reasons;
    expect(failureWords("That is not a full web address.").lines).toEqual(R.notFull);
    expect(failureWords("We cannot read that address.").lines).toEqual(R.cannot);
    expect(failureWords("Too many redirects.").lines).toEqual(R.redirects);
    expect(failureWords("The page did not answer in time.").lines).toEqual(R.timeout);
    expect(failureWords("We could not open that page.").lines).toEqual(R.wontOpen);
    expect(failureWords("That address is not a web page we can read.").lines).toEqual(R.notPage);
    expect(failureWords("We found too little text on that page.").lines).toEqual(R.little);
    expect(failureWords("The reading did not finish. Try again later.").lines).toEqual(R.stopped);
    expect(failureWords(FIND_TERMS.none).lines).toEqual(R.noTerms);
    expect(failureWords(TDM_REFUSAL).lines).toEqual(R.reserved);
    // Written out in lib/after-link.ts: it must stay the same as the switch's own line.
    expect(failureWords(READINGS_OFF).lines).toEqual(R.off);
  });

  it("offer the paste line only after a site that kept our reader out", () => {
    expect(failureWords("The site refused our reader.")).toEqual({ lines: AFTER_LINK.failed.reasons.refused, paste: true });
    expect(failureWords("This site asks robots not to read that page.").paste).toBe(true);
    expect(failureWords(TDM_REFUSAL).paste).toBe(false);
    expect(failureWords("We found too little text on that page.").paste).toBe(false);
  });

  it("show any other message as it is, and nothing for none", () => {
    expect(failureWords("Read again failed. Try again later.")).toEqual({ lines: ["Read again failed. Try again later."], paste: false });
    expect(failureWords(null).lines).toEqual([]);
  });

  it("say a held document is an add-on when the system held it, and otherwise a public body's", () => {
    expect(heldAs({ held_from: "Productivity" })).toBe("addOn");
    expect(heldAs({ held_from: null })).toBe("publicBody");
  });

  it("say why pasting is closed, the site's own wish first", () => {
    const open = { reserves: false, neverRead: false, tries: 0, maxTries: 3, mine: true, siteRefused: false };
    expect(pasteClosed(open)).toBeNull();
    expect(pasteClosed({ ...open, reserves: true, neverRead: true })).toEqual(AFTER_LINK.paste.reserved);
    expect(pasteClosed({ ...open, neverRead: true })).toEqual(AFTER_LINK.paste.neverRead);
    expect(pasteClosed({ ...open, mine: false })).toEqual(AFTER_LINK.paste.notYours);
    // A site that blocks our reader may be pasted by anyone signed in (22 Dec 2026).
    expect(pasteClosed({ ...open, mine: false, siteRefused: true })).toBeNull();
    expect(pasteClosed({ ...open, tries: 3 })).toEqual(AFTER_LINK.paste.usedUp);
  });
});
