import { describe, expect, it } from "vitest";
import { dropCompany } from "@/lib/title";

// Made up companies only.
describe("a title without the company's name", () => {
  it("drops a whole name, with any separator", () => {
    expect(dropCompany("Shopco", "Shopco Terms of Service")).toBe("Terms of Service");
    expect(dropCompany("Shopco", "Shopco: Privacy Policy")).toBe("Privacy Policy");
    expect(dropCompany("Shopco", "Shopco | Terms")).toBe("Terms");
  });

  it("drops a possessive with it", () => {
    expect(dropCompany("Shopco", "Shopco's Terms")).toBe("Terms");
    expect(dropCompany("Shopco", "Shopco’s Terms")).toBe("Terms");
  });

  it("keeps a title where the name is only part of a word", () => {
    expect(dropCompany("Bigco AI", "Bigco AIs Terms of Service")).toBe("Bigco AIs Terms of Service");
    expect(dropCompany("Shop", "Shopco Terms")).toBe("Shopco Terms");
  });

  it("keeps a title that is the name alone, or has no name", () => {
    expect(dropCompany("Shopco", "Shopco")).toBe("Shopco");
    expect(dropCompany("", "Terms")).toBe("Terms");
    expect(dropCompany("Shopco", "Terms of Use")).toBe("Terms of Use");
  });
});
