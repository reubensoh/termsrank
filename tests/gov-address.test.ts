import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isGovernmentAddress } from "@/lib/gov-address";
import { METHOD_SCOPE } from "@/lib/copy";

// The PO, 28 Dec 2026: government documents go up on their own, only from a government web address.
describe("a government web address", () => {
  it.each(["https://www.iras.gov.sg/terms", "https://gov.sg/privacy", "https://www.gov.uk/help/terms-conditions", "https://www.usa.gov/privacy", "https://commission.europa.eu/legal-notice", "https://www.canada.gc.ca/terms", "https://army.mil/privacy"])(
    "passes for %s",
    (url) => expect(isGovernmentAddress(url)).toBe(true),
  );

  it.each(["https://gov-sg.com/terms", "https://www.govsg.com/terms", "https://gov.sg.example.com/terms", "https://www.example.com/gov.sg", "https://notgov.uk/terms", "not an address"])(
    "fails for %s",
    (url) => expect(isGovernmentAddress(url)).toBe(false),
  );

  it("is what the method page says", () => {
    expect(METHOD_SCOPE).toContain("Government documents come from government web addresses.");
    expect(readFileSync("lib/run-reading.ts", "utf8")).toContain("isGovernmentAddress(page.url || url)");
  });
});
