import { describe, expect, it } from "vitest";
import { versionLines } from "@/lib/admin-versions";

// Made up versions only. "Today" is fixed so the dates hold.
const today = "2026-12-21";

describe("versions in the admin list (21 Dec 2026)", () => {
  it("say a version not yet in force starts on its date, and the one it replaces still applies until the day before", () => {
    const all = [
      { id: "old", replaces: null, effective_on: "2025-01-01" },
      { id: "new", replaces: "old", effective_on: "2027-01-01" },
    ];
    const v = versionLines(all, today);
    expect(v.line("new")).toBe("From 1 Jan 2027");
    expect(v.line("old")).toBe("Until 31 Dec 2026");
    // The newer version sits above the one it replaces.
    expect(v.depth("new")).toBeLessThan(v.depth("old"));
  });

  it("say Replaced only once the newer version is in force, and nothing for a single version", () => {
    const all = [
      { id: "old", replaces: null, effective_on: "2024-01-01" },
      { id: "new", replaces: "old", effective_on: "2026-06-01" },
      { id: "only", replaces: null, effective_on: null },
    ];
    const v = versionLines(all, today);
    expect(v.line("old")).toBe("Replaced");
    expect(v.line("new")).toBeNull();
    expect(v.line("only")).toBeNull();
  });

  it("never loops on versions pointing at each other", () => {
    const v = versionLines([{ id: "a", replaces: "b" }, { id: "b", replaces: "a" }], today);
    expect(v.depth("a")).toBeLessThan(10);
  });
});
