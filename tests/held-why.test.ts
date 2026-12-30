import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_HELD_WHY } from "@/lib/copy";
import { heldLine, heldWhy } from "@/lib/held-why";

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
    expect(heldWhy(doc("https://example-shop.test/terms", "Big Brand"), []).why).toBe("name");
  });

  it("says the site doesn't link to the page when the name fits", () => {
    expect(heldWhy(doc("https://docs.examplescreener.test/terms", "Example Screener"), []).why).toBe("link");
  });

  it("says the site doesn't link to the page when the site was published before under the same name", () => {
    const before = doc("https://parentco.test/privacy", "Other Name", { awaiting_check: false });
    expect(heldWhy(doc("https://parentco.test/terms/supplier", "Other Name"), [before]).why).toBe("link");
  });

  // Moved pin (30 Dec 2026): a site published under another name now says so, with the names.
  it("names the site's other names when the link's name isn't one of them", () => {
    const before = doc("https://parentco.test/media/terms", "Parent Media Services", { awaiting_check: false });
    const d = doc("https://parentco.test/privacy", "Parent");
    expect(heldWhy(d, [before, d])).toEqual({ why: "other", names: ["Parent Media Services"] });
    expect(heldLine(d, [before, d])).toBe("We've published this site as Parent Media Services. Check which name fits.");
  });

  it("is shown beside the Publish button, in words that name the check", () => {
    const page = readFileSync("app/admin/page.tsx", "utf8");
    expect(page).toContain("{heldLine(d, docs ?? [])}");
    expect(page).not.toContain("A site nobody has published. Check the name and the page first.");
    expect(ADMIN_HELD_WHY.name).toMatch(/name/);
    expect(ADMIN_HELD_WHY.link).toMatch(/link/);
  });
});
