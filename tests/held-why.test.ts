import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_HELD_WHY } from "@/lib/copy";
import { heldWhy } from "@/lib/held-why";

// Made up sites only.
const doc = (url: string, company: string, over: Partial<{ status: string; awaiting_check: boolean }> = {}) => ({
  url,
  company,
  status: "done",
  awaiting_check: true,
  read_at: "2026-12-29T00:00:00Z",
  ...over,
});

describe("why a link waits for an admin (the PO, 29 Dec 2026)", () => {
  it("says the name doesn't fit when a new site's name isn't its own address", () => {
    expect(heldWhy(doc("https://example-shop.test/terms", "Big Brand"), [])).toBe("name");
  });

  it("says the site doesn't link to the page when the name fits", () => {
    expect(heldWhy(doc("https://docs.examplescreener.test/terms", "Example Screener"), [])).toBe("link");
  });

  it("says the site doesn't link to the page when the site was published before, whatever its name", () => {
    const before = doc("https://parentco.test/privacy", "Other Name", { awaiting_check: false });
    expect(heldWhy(doc("https://parentco.test/terms/supplier", "Other Name"), [before])).toBe("link");
  });

  it("is shown beside the Publish button, in words that name the check", () => {
    const page = readFileSync("app/admin/page.tsx", "utf8");
    expect(page).toContain("{ADMIN_HELD_WHY[heldWhy(d, docs ?? [])]}");
    expect(page).not.toContain("A site nobody has published. Check the name and the page first.");
    expect(ADMIN_HELD_WHY.name).toMatch(/name/);
    expect(ADMIN_HELD_WHY.link).toMatch(/link/);
  });
});
