import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allOpenLabel } from "@/lib/copy";

describe("the open all button", () => {
  const s = readFileSync("app/_ui/open-all.tsx", "utf8");

  it("reads Open all, then Close all once every point is open", () => {
    expect(allOpenLabel(false)).toBe("Open all");
    expect(allOpenLabel(true)).toBe("Close all");
    expect(s).toContain("setAllOpen(all.length > 0 && all.every((d) => d.open))");
  });

  it("closes them all when every point is open, and follows points opened by hand", () => {
    expect(s).toContain("const open = !allOpen;");
    expect(s).toContain('document.addEventListener("toggle", check, true)');
    expect(s).toContain("aria-expanded={allOpen}");
  });
});
