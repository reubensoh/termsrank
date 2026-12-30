import { describe, expect, it } from "vitest";
import { dropCompany, withoutCompany } from "@/lib/title";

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

// A list never shows the company's name twice, even after a person renames the company (the PO, 30 Dec 2026).
describe("a title as a list shows it", () => {
  it("drops the whole name, or the last words of it", () => {
    expect(withoutCompany("Fruit Media Services", "Media Services Terms and Conditions")).toBe("Terms and Conditions");
    expect(withoutCompany("Fruit Drive", "Drive Additional Terms of Service")).toBe("Additional Terms of Service");
    expect(withoutCompany("Fruit Drive", "Fruit Drive Additional Terms of Service")).toBe("Additional Terms of Service");
    expect(withoutCompany("Bigco AI", "Bigco AI's Terms of Service")).toBe("Terms of Service");
    expect(withoutCompany("Fruit Drive", "Drive additional terms")).toBe("Additional terms");
  });

  it("never drops a short word, a word for a kind of document, part of a word, or everything", () => {
    expect(withoutCompany("Bigco AI", "AI Terms")).toBe("AI Terms");
    expect(withoutCompany("Fruit Media Services", "Services Agreement")).toBe("Services Agreement");
    expect(withoutCompany("Fruit Drive", "Drivers Terms")).toBe("Drivers Terms");
    expect(withoutCompany("Shopco", "Shopco")).toBe("Shopco");
    expect(withoutCompany("Shopco", "Terms of Service")).toBe("Terms of Service");
    expect(withoutCompany(null, "Terms of Service")).toBe("Terms of Service");
  });
});
