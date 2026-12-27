import { describe, expect, it } from "vitest";
import { ADMIN_HELD_KIND, READ_WITH } from "@/lib/copy";
import { canon, docName, labelOf, namedBy, namedDoc, namesOf, whereShown, type Linkable } from "@/lib/sub-documents";

// Made up companies only. Held documents with the documents they name (the PO, 27 Dec 2026).
const doc = (company: string, over: Partial<Linkable> = {}): Linkable => ({
  slug: `${company}-${over.title ?? over.doc_type ?? "terms"}`.toLowerCase().replace(/\s+/g, "-"),
  company,
  parent: null,
  parent_by: "reader",
  title: "Terms of Service",
  doc_type: "terms",
  status: "done",
  industry: "Shopping",
  awaiting_check: false,
  read_at: "2026-12-20T00:00:00Z",
  ...over,
});
const held = (company: string, names: string[], over: Partial<Linkable> = {}) =>
  doc(company, { industry: "Held", held_from: "AI tools", kind: "add_on", kind_by: "reader", title: "Supplemental Terms", other_docs: names.map((name) => ({ name })), ...over });

describe("a name as words", () => {
  it("drops case, the, possessives and a closing s", () => {
    expect(canon("The Bigco AIs’ Terms")).toBe(canon("bigco AI term"));
    expect(canon("Bigco's Terms of Service")).toBe("bigco term of service");
    expect(canon("Terms of Use")).not.toBe(canon("Terms of Service"));
  });
});

describe("the document a held document names", () => {
  const social = doc("Socialco", { parent: "Bigco" });
  const photo = doc("Photoco", { parent: "Bigco", title: "Terms of Use" });
  const search = doc("Searchco", { parent: null });
  const searchPrivacy = doc("Searchco", { doc_type: "privacy", title: "Privacy Policy" });
  const video = doc("Videoco", { parent: "Searchco" });
  const docs = [social, photo, search, searchPrivacy, video];

  it("matches the company's own name and title first", () => {
    const app = held("Chatco", [], { parent: "Searchco" });
    expect(namedDoc("Searchco Terms of Service", app, docs)).toBe(search);
    expect(namedDoc("Searchco Privacy Policy", app, docs)).toBe(searchPrivacy);
  });

  it("with no company named, matches the same company only", () => {
    const own = held("Searchco", []);
    expect(namedDoc("Privacy Policy", own, docs)).toBe(searchPrivacy);
    expect(namedDoc("Privacy Policy", held("Chatco", []), docs)).toBeNull();
  });

  it("then a document whose parent the reader found under that name", () => {
    const app = held("Museco", [], { parent: "Bigco" });
    expect(namedDoc("Bigco Terms of Service", app, docs)).toBe(social);
    expect(namedDoc("Bigco Terms of Use", app, docs)).toBe(photo);
  });

  it("never through a parent a person set", () => {
    const app = held("Museco", []);
    expect(namedDoc("Bigco Terms of Service", app, [doc("Socialco", { parent: "Bigco", parent_by: "person" })])).toBeNull();
  });

  it("is no match when two companies fit", () => {
    const twins = [doc("Socialco", { parent: "Bigco" }), doc("Chatco", { parent: "Bigco" })];
    expect(namedDoc("Bigco Terms of Service", held("Museco", []), twins)).toBeNull();
  });

  it("takes the newest reading of one company's document", () => {
    const old = doc("Searchco", { read_at: "2026-01-01T00:00:00Z" });
    expect(namedDoc("Searchco Terms of Service", held("Chatco", []), [old, search])).toBe(search);
  });

  it("matches a held document whose title carries its company", () => {
    const ai = held("Bigco AI", [], { title: "Bigco AIs Terms of Service" });
    expect(namedDoc("Bigco AI Terms of Service", held("Museco", []), [ai])).toBe(ai);
  });
});

describe("names, both ways", () => {
  const social = doc("Socialco", { parent: "Bigco" });
  const muse = held("Museco", ["Bigco Terms of Service", "Museco Privacy Policy", "bigco terms of service"], { parent: "Bigco" });
  const sameCo = held("Socialco", ["Terms of Service"], { title: "Creator Terms" });
  const docs = [social, muse, sameCo];

  it("lists each name once, with its match or none", () => {
    expect(namesOf(muse, docs).map((m) => [m.name, m.doc?.slug ?? null])).toEqual([
      ["Bigco Terms of Service", social.slug],
      ["Museco Privacy Policy", null],
    ]);
  });

  it("lists on a page the held documents that name it, but not the same company's, which show by name", () => {
    expect(namedBy(social, docs, false)).toEqual([muse]);
  });

  it("never lists a held document a person held or one waiting for a check", () => {
    const personal = held("Museco", ["Bigco Terms of Service"], { kind_by: "person" });
    const waiting = held("Museco", ["Bigco Terms of Service"], { awaiting_check: true });
    expect(namedBy(social, [social, personal, waiting], false)).toEqual([]);
  });
});

describe("where a held document shows, for admins", () => {
  it("under its company's published readings and under what it names", () => {
    const social = doc("Socialco", { parent: "Bigco" });
    const muse = held("Museco", ["Bigco Terms of Service", "Museco Privacy Policy"], { parent: "Bigco" });
    const mine = doc("Museco", { title: "Terms of Service" });
    const { under, missing } = whereShown(muse, [social, muse, mine, doc("Otherco")]);
    expect(under.map(docName)).toEqual(["Museco Terms", "Socialco Terms"]);
    expect(missing).toEqual(["Museco Privacy Policy"]);
  });

  it("nowhere when nothing matches", () => {
    const lone = held("Loneco", ["Loneco Privacy Policy"]);
    expect(whereShown(lone, [lone, doc("Loneco", { status: "failed" }), doc("Loneco", { awaiting_check: true })])).toEqual({ under: [], missing: ["Loneco Privacy Policy"] });
  });

  it("says so in words, each line ten words or fewer before the names", () => {
    expect(ADMIN_HELD_KIND.under("Shopco Terms")).toBe("Shown under Shopco Terms.");
    expect(ADMIN_HELD_KIND.nowhere).toBe("Shown nowhere yet.");
    expect(ADMIN_HELD_KIND.missing("Shopco Privacy Policy")).toBe("It names these, which we do not show: Shopco Privacy Policy.");
    for (const line of [READ_WITH.heading, READ_WITH.line, READ_WITH.notHere, READ_WITH.byHeading, READ_WITH.byLine]) {
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(line).not.toMatch(/[–—]| - /);
    }
  });
});

describe("a document's name in a list", () => {
  it("gives the company once", () => {
    expect(labelOf({ company: "Bigco AI", title: "Bigco AIs Terms of Service", doc_type: "terms" })).toBe("Bigco AIs Terms of Service");
    expect(labelOf({ company: "Socialco", title: "Terms of Service", doc_type: "terms" })).toBe("Socialco Terms of Service");
    expect(labelOf({ company: "Socialco", title: null, doc_type: "privacy" })).toBe("Socialco Privacy Policy");
  });
});
