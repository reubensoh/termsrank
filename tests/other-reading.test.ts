import { describe, expect, it } from "vitest";
import { SEE_OTHER } from "@/lib/copy";
import { otherReading } from "@/lib/other-reading";

// Made up companies only (the PO, 27 Dec 2026).
const doc = (id: string, company: string, doc_type: string, over: Record<string, unknown> = {}) => ({
  id,
  slug: id,
  company,
  doc_type,
  service_kind: "consumer",
  read_at: "2026-12-01T00:00:00Z",
  effective_on: null as string | null,
  ...over,
});

describe("the company's other reading", () => {
  const terms = doc("t", "Shopco", "terms");
  it("finds the same company's privacy policy for its terms, and the other way round", () => {
    const privacy = doc("p", "shopco", "privacy");
    expect(otherReading(terms, [terms, privacy, doc("o", "Otherco", "privacy")])).toBe(privacy);
    expect(otherReading(privacy, [terms, privacy])).toBe(terms);
  });

  it("is none when we hold none", () => {
    expect(otherReading(terms, [terms, doc("o", "Otherco", "privacy")])).toBeNull();
  });

  it("prefers the same kind of service, then the newest reading, and never one not yet in force", () => {
    const business = doc("b", "Shopco", "privacy", { service_kind: "business", read_at: "2026-12-20T00:00:00Z" });
    const old = doc("o1", "Shopco", "privacy", { read_at: "2026-01-01T00:00:00Z" });
    const fresh = doc("o2", "Shopco", "privacy", { read_at: "2026-12-10T00:00:00Z" });
    const later = doc("o3", "Shopco", "privacy", { read_at: "2026-12-25T00:00:00Z", effective_on: "2099-01-01" });
    expect(otherReading(terms, [terms, business, old, fresh, later])).toBe(fresh);
  });

  it("says so in ten words or fewer, with no dashes", () => {
    for (const line of [SEE_OTHER.privacy("Shopco"), SEE_OTHER.terms("Shopco")]) {
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(line).not.toMatch(/[–—]| - /);
    }
    expect(SEE_OTHER.privacy("Shopco")).toBe("See our reading of Shopco's privacy policy.");
  });
});
