import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BundlePicker } from "@/app/admin/bundle/picker";
import { ADMIN_BUNDLE } from "@/lib/copy";

// Made up rows only.
const rows = [
  { id: "1", name: "Shop AI Terms", withNames: "Shop Terms", result: "Not combined yet." },
  { id: "2", name: "Shop Extra Terms", withNames: "Shop Terms", result: "Not combined yet." },
];

describe("choosing add-ons to combine (27 Dec 2026)", () => {
  it("starts with none chosen and a button that cannot start a reading", () => {
    const html = renderToStaticMarkup(createElement(BundlePicker, { rows, max: 6, action: async () => {} }));
    expect(html).toContain(ADMIN_BUNDLE.chosen(0, ""));
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Choose add-ons to combine<\/button>/);
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
  });

  it("says how many it reads, and names them before any paid reading", () => {
    expect(ADMIN_BUNDLE.button(1)).toBe("Combine and read 1 add-on");
    expect(ADMIN_BUNDLE.button(3)).toBe("Combine and read 3 add-ons");
    expect(ADMIN_BUNDLE.chosen(2, "A; B")).toBe("2 chosen: A; B.");
    expect(ADMIN_BUNDLE.confirm(2, "A; B")).toContain("Combine and read 2: A; B?");
  });
});
