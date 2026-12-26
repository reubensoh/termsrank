import { describe, expect, it } from "vitest";
import { ADMIN_HELD_KIND } from "@/lib/copy";
import { docName, whereShown } from "@/lib/sub-documents";

// Made up companies only. Where a held document shows, for admins (the PO, 27 Dec 2026).
const doc = (company: string, over: Record<string, unknown> = {}) => ({
  company,
  parent: null as string | null,
  doc_type: "terms",
  status: "done",
  industry: "Shopping",
  awaiting_check: false,
  ...over,
});

describe("where a held document shows", () => {
  it("shows under its company's published readings, matched by name", () => {
    const held = doc("Shopco", { industry: "Held", parent: "Bigco" });
    const docs = [held, doc("shopco "), doc("Shopco", { doc_type: "privacy" }), doc("Bigco")];
    const { under, parentHas } = whereShown(held, docs);
    expect(under.map(docName)).toEqual(["shopco Terms", "Shopco Privacy"]);
    expect(parentHas).toEqual([]);
  });

  it("shows nowhere when its company has nothing published, and lists what its parent has", () => {
    const held = doc("Appco", { industry: "Held", parent: "Bigco" });
    const docs = [held, doc("Appco", { awaiting_check: true }), doc("Bigco"), doc("Otherco", { parent: "Bigco" }), doc("Bigco", { status: "failed" })];
    const { under, parentHas } = whereShown(held, docs);
    expect(under).toEqual([]);
    expect(parentHas.map(docName)).toEqual(["Bigco Terms", "Otherco Terms"]);
  });

  it("says so in words", () => {
    expect(ADMIN_HELD_KIND.under("Shopco Terms")).toBe("Shown under Shopco Terms.");
    expect(ADMIN_HELD_KIND.nowhere("Appco")).toBe("Shown nowhere yet: nothing from Appco is published.");
    expect(ADMIN_HELD_KIND.parentHas("Bigco", "Bigco Terms")).toBe("Its parent, Bigco, has Bigco Terms. Matched by name only.");
  });
});
