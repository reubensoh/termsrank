import { describe, expect, it } from "vitest";
import { NOT_READ_HOME } from "@/lib/copy";

// The mobile feedback, 28 Dec 2026, after the legal read.
describe("the not-read section's words", () => {
  it("says we can't read these pages, with no hint of a way round", () => {
    expect(NOT_READ_HOME.heading).toBe("Pages we can't read");
    expect(NOT_READ_HOME.heading).not.toContain("ourselves");
  });

  it("tells members a paste is checked before everyone sees it", () => {
    expect(NOT_READ_HOME.member[2]).toBe("Once we've checked it, everyone can see it.");
    expect(NOT_READ_HOME.visitor).toContain(NOT_READ_HOME.member[2]);
  });
});
