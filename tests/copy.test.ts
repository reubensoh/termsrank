import { describe, expect, it } from "vitest";
import * as copy from "@/lib/copy";

// House rules for every line in lib/copy.ts: at most 10 words a sentence, no dashes.
const lines = Object.entries(copy as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string");
const longest = (s: string) => Math.max(0, ...s.split(/(?<=[.?!])\s+/).map((x) => x.split(/\s+/).filter(Boolean).length));

describe("copy", () => {
  it("keeps the signed words exactly", () => {
    expect(copy.HOME_HEADLINE).toBe("Terms and policies, ranked");
    expect(copy.ORIGIN_LINE).toBe("Built at Supabase Builder Day, Singapore, 10 December 2026.");
    expect(copy.MADE_BY).toBe("Made by Regal Pines.");
  });

  it.each(["HOME_HEADLINE", "ORIGIN_LINE", "MADE_BY", "TAB_TITLE", "GAMBLING_SCOPE"])("holds the signed line %s", (name) => {
    expect(lines.map(([k]) => k)).toContain(name);
  });

  it.each(lines.filter(([k]) => !["DESCRIPTION"].includes(k)))(
    "%s keeps sentences to 10 words",
    (_k, v) => expect(longest(v)).toBeLessThanOrEqual(10),
  );

  it("keeps the brief 4 lines exactly, signed 13 Dec 2026", () => {
    expect(copy.HOW_WE_SCORE).toBe("How we score");
    expect(copy.leagueSummary(54.2, 25)).toBe("Median 54.2 across 25 documents.");
    expect(copy.UNDER_TABLE).toBe("A higher score means the document promises you more.");
    expect(copy.DOC_POINTS_HEADING).toBe("The eight points, in the document's own words");
    expect(copy.NOT_READ_OFF).toBe("Not read yet. New readings are switched off right now.");
    expect(copy.SHOW_MORE).toBe("Show 20 more");
    expect(copy.SHOW_FEWER).toBe("Show fewer");
    expect(copy.TABLE_CAPTION_LOW).toBe("Ranked by score, lowest first.");
    expect(copy.jointPlace("10th")).toBe("joint 10th");
    expect(copy.AUDIENCE_WORDS).toEqual({ consumer: "For consumers", business: "For businesses" });
    expect(copy.KIND_PLURAL).toEqual({ terms: "Terms of service", privacy: "Privacy policies" });
    expect(copy.leagueHeading("consumer-terms")).toBe("Consumer terms of service");
    expect(copy.leagueHeading("business-privacy")).toBe("Business privacy policies");
    expect(copy.rankLine("19th", 20, "consumer-terms")).toBe("19th of 20 in consumer terms of service.");
    expect(copy.rankWithMedian("31st", 48, "consumer-terms", 22.3)).toBe("31st of 48 in consumer terms of service (median 22.3).");
    // Pin moved 26 Dec 2026: both medians on the score panel are the industry's, in the art director's words (the PO).
    expect(copy.industryMedianLine(60)).toBe("Industry median 60.0");
    expect(copy.industryMedianLine(41.25)).toBe("Industry median 41.3");
    expect(copy.CLARITY_NOT_SCORED).toBe("Not part of the score.");
  });

  it("names point 8 as the PO signed it, 19 Dec 2026", async () => {
    const { POINTS } = await import("@/lib/questions");
    expect(POINTS[7]).toEqual({ n: 8, short: "Leaving and closing", q: "Can you leave, and what does it cost?" });
  });

  it("holds the page lines of 18 and 19 Dec 2026", () => {
    expect(copy.HOME_SUBHEAD).toBe("The higher the score, the more they favour you.");
    expect(copy.TAB_TITLE).toBe("TermsRank: Terms and policies, ranked");
    // Moved 21 Dec 2026: the PO's new share words.
    expect(copy.DESCRIPTION).toBe("Discover companies that promise you more.");
    expect(copy.SHARE_TITLE).toBe("TermsRank: Know what you agree to.");
    expect(copy.scoredOn(5)).toBe("Scored on 5 of 8 points"); // walkthrough, 28 Dec 2026: one form everywhere
  });

  it("holds the recourse marker, PENDING the PO's signature", () => {
    expect(copy.RECOURSE_MARKER).toBe("Label set by the recourse rule");
  });

  it("holds the guard's lines, PENDING the PO's signature", () => {
    expect(copy.HELD_LINE).toBe("We do not show this type of document yet.");
    expect(copy.adminHidden("Gambling")).toBe("Hidden from the public: Gambling.");
  });

  it.each(lines)("%s has no dashes", (_k, v) => {
    expect(v).not.toMatch(/[‒-―]|\s-\s/);
  });
});
