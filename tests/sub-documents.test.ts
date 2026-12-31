import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up documents only. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({
  doc: {} as Record<string, unknown>,
  answer: {} as unknown,
  updates: [] as { value: Record<string, unknown>; guard?: string }[],
  viewer: { id: "a", isAdmin: true } as null | { id: string; isAdmin: boolean },
  jobs: [] as (() => unknown)[],
  noticed: [] as string[],
}));

vi.mock("@/lib/region", async (real) => ({ ...(await real<typeof import("@/lib/region")>()), askFacts: async () => state.answer }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw Object.assign(new Error("redirect"), { to }); } }));
vi.mock("next/server", () => ({ after: (f: () => unknown) => state.jobs.push(f) }));
vi.mock("@/lib/live-email", () => ({ noticeIfLive: async (_db: unknown, id: string) => state.noticed.push(id) }));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    from: () => ({
      select: () => {
        const q = { eq: () => q, not: () => q, maybeSingle: async () => ({ data: state.doc }), then: (ok: (v: unknown) => void) => ok({ data: [] }) };
        return q;
      },
      update: (value: Record<string, unknown>) => {
        const entry: { value: Record<string, unknown>; guard?: string } = { value };
        state.updates.push(entry);
        const q = { eq: () => q, or: (g: string) => ((entry.guard = g), q), then: (ok: (v: unknown) => void) => ok({ error: null }) };
        return q;
      },
    }),
  }),
}));

const { decideKind } = await import("@/lib/sub-documents");
const { findFacts } = await import("@/lib/find-facts");
const { FACTS_SYSTEM, KIND_RULES } = await import("@/lib/region");

const TEXT = "Acceptable Use Policy. These rules apply when you use Sample. Developer Terms. These Developer Terms supplement the Sample Terms of Service. This Website Terms of Use covers only your use of the sample.test website.";
type Answer = import("@/lib/region").RegionAnswer;
const answer = (more: Partial<Answer> = {}): Answer => ({
  scope: "everywhere_or_unstated", places: [], quote: "", parent: "", parent_quote: "", parent_kind: "provides", kind: "main", kind_quote: "", ...more,
});
const kindUpdate = () => state.updates.find((u) => "kind" in u.value)!;

beforeEach(() => {
  Object.assign(state, { doc: { company: "Sample", doc_type: "terms", industry: "Games", held_from: null }, answer: answer(), updates: [], viewer: { id: "a", isAdmin: true }, jobs: [], noticed: [] });
});

describe("what kind of document it is (21 Dec 2026)", () => {
  it("stands only when its quote is in the text; otherwise the document is main", () => {
    expect(decideKind(answer({ kind: "rules", kind_quote: "Acceptable Use Policy." }), "terms", TEXT)).toEqual({ kind: "rules", kind_quote: "Acceptable Use Policy." });
    expect(decideKind(answer({ kind: "add_on", kind_quote: "These Developer Terms supplement the Sample Terms of Service." }), "terms", TEXT).kind).toBe("add_on");
    expect(decideKind(answer({ kind: "rules", kind_quote: "Community Guidelines" }), "terms", TEXT)).toEqual({ kind: "main", kind_quote: null });
    expect(decideKind(answer({ kind: "extra_agreement", kind_quote: "" }), "terms", TEXT).kind).toBe("main");
    expect(decideKind(answer(), "terms", TEXT)).toEqual({ kind: "main", kind_quote: null });
  });

  it("never holds a privacy policy as website only", () => {
    const site = answer({ kind: "website_only", kind_quote: "This Website Terms of Use covers only your use of the sample.test website." });
    expect(decideKind(site, "terms", TEXT).kind).toBe("website_only");
    expect(decideKind(site, "privacy", TEXT).kind).toBe("main");
  });

  it("asks in the same small call as the region and parent, in the words agreed", () => {
    expect(FACTS_SYSTEM).toContain(KIND_RULES);
    for (const line of [
      "A service made for developers, creators or businesses, whose main terms are written for those people, is main. GitHub's terms of service are main.",
      "A rewards or loyalty programme people join is main, unless it says it adds to the main terms of an app or service. Saying that website terms also apply does not make it add_on.",
      "For add_on and website_only, copy the sentence that says so. A title alone is not enough.",
      "If you are unsure, answer main.",
      "A privacy policy is never website_only.",
    ])
      expect(KIND_RULES).toContain(line);
    expect(KIND_RULES).not.toMatch(/[—–]/);
  });
});

describe("finding a sub-document without a person (21 Dec 2026; no longer held, 28 Dec 2026)", () => {
  // The PO, 28 Dec 2026: every document is ranked when it says enough. The kind is recorded and holds nothing.
  it("records its kind and quote, and leaves it in its own industry", async () => {
    state.answer = answer({ kind: "rules", kind_quote: "Acceptable Use Policy." });
    await findFacts("d1", "https://sample.test/aup", TEXT);
    expect(kindUpdate().value).toMatchObject({ kind: "rules", kind_quote: "Acceptable Use Policy.", kind_by: "reader", kind_version: "kind-1" });
    expect(kindUpdate().value).not.toHaveProperty("industry");
    expect(kindUpdate().value).not.toHaveProperty("held_from");
    expect(kindUpdate().value.kind_checked_at).toEqual(expect.any(String));
    // Never over a person's choice, even if one lands while the AI answers.
    expect(kindUpdate().guard).toBe("kind_by.is.null,kind_by.neq.person");
  });

  it("changes no reading: only its kind", async () => {
    state.answer = answer({ kind: "rules", kind_quote: "Acceptable Use Policy." });
    await findFacts("d1", "https://sample.test/aup", TEXT);
    expect(Object.keys(kindUpdate().value).sort()).toEqual(["kind", "kind_by", "kind_checked_at", "kind_quote", "kind_version"]);
  });

  it("shows a document it held again, in its own industry, once it is found to be main", async () => {
    state.doc = { ...state.doc, industry: "Held", held_from: "Games", kind: "rules", kind_by: "reader" };
    await findFacts("d1", "https://sample.test/terms", TEXT);
    expect(kindUpdate().value).toMatchObject({ kind: "main", kind_quote: null, industry: "Games", held_from: null });
  });

  it("leaves a document a person put in Held as theirs", async () => {
    state.doc = { ...state.doc, industry: "Held", held_from: null };
    state.answer = answer({ kind: "rules", kind_quote: "Acceptable Use Policy." });
    await findFacts("d1", "https://sample.test/aup", TEXT);
    expect(kindUpdate().value).not.toHaveProperty("industry");
    state.updates = [];
    state.answer = answer();
    await findFacts("d1", "https://sample.test/aup", TEXT);
    expect(kindUpdate().value).not.toHaveProperty("industry");
  });

  // 28 Dec 2026: a person who picks Held in /admin after the system held it as an add-on keeps their Held.
  it("leaves a person's Held alone even when the system held it first", async () => {
    state.doc = { ...state.doc, industry: "Held", industry_by: "person", held_from: "Games", kind: "rules", kind_by: "reader" };
    await findFacts("d1", "https://sample.test/terms", TEXT);
    expect(kindUpdate().value).toMatchObject({ kind: "main" });
    expect(kindUpdate().value).not.toHaveProperty("industry");
  });

  it("never looks again once a person has chosen", async () => {
    state.doc = { ...state.doc, kind_by: "person", region_by: "person", parent_by: "person" };
    state.answer = answer({ kind: "rules", kind_quote: "Acceptable Use Policy." });
    await findFacts("d1", "https://sample.test/aup", TEXT);
    expect(state.updates).toEqual([]);
  });

  it("in a catch-up, finds only the kind when the region and parent were found before", async () => {
    const done = "2026-12-21T00:00:00Z";
    state.doc = { ...state.doc, region_checked_at: done, parent_checked_at: done };
    await findFacts("d1", "https://sample.test/terms", TEXT, { missingOnly: true });
    expect(state.updates.map((u) => Object.keys(u.value).some((k) => k.startsWith("kind")))).toEqual([true]);
  });
});

describe("showing it anyway (21 Dec 2026)", () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };
  const landing = (p: Promise<unknown>) => p.then(() => "none", (e: { to?: string }) => e.to ?? String(e));

  it("puts it back in its industry, and a person's choice stands", async () => {
    vi.resetModules();
    const { showAnyway } = await import("@/app/actions");
    state.doc = { industry: "Held", held_from: "Games" };
    expect(await landing(showAnyway(form({ id: "d1" })))).toBe("/admin");
    expect(state.updates.at(-1)!.value).toEqual({ industry: "Games", held_from: null, kind_by: "person" });
    // The adder may have asked for an email when it goes live (23 Dec 2026).
    await Promise.all(state.jobs.map((f) => f()));
    expect(state.noticed).toEqual(["d1"]);
  });

  it("is a person's choice too when an admin moves it out of Held by hand", async () => {
    const { setIndustry } = await import("@/app/actions");
    state.doc = { held_from: "Games" };
    await landing(setIndustry(form({ id: "d1", industry: "Education" })));
    expect(state.updates.at(-1)!.value).toMatchObject({ industry: "Education", industry_by: "person", held_from: null, kind_by: "person" });
    await Promise.all(state.jobs.map((f) => f()));
    expect(state.noticed).toEqual(["d1"]);
  });

  it("is for admins only", async () => {
    const { showAnyway } = await import("@/app/actions");
    state.viewer = null;
    expect(await landing(showAnyway(form({ id: "d1" })))).toBe("/");
    expect(state.updates).toEqual([]);
  });
});

describe("regions without a person (21 Dec 2026)", () => {
  it("leave a region the quote does not prove empty, with no note and nothing to accept", async () => {
    state.answer = answer({ scope: "everywhere_or_unstated", places: [] });
    await findFacts("d1", "https://sample.test/en_GB/terms", TEXT);
    const region = state.updates.find((u) => "applies_to" in u.value)!.value;
    expect(region).toMatchObject({ applies_to: null, region_quote: null, region_flag: null, region_suggested: null, region_by: null });
  });

  it("leave it empty too when the AI names a place its quote does not hold", async () => {
    state.answer = answer({ scope: "some_places", places: ["Testland"], quote: "These rules apply when you use Sample." });
    await findFacts("d1", "https://sample.test/terms", TEXT);
    const region = state.updates.find((u) => "applies_to" in u.value)!.value;
    expect(region).toMatchObject({ applies_to: null, region_quote: null, region_flag: null, region_suggested: null });
  });

  it("set a region its quote proves", async () => {
    const text = `${TEXT} These Terms apply to you if you live in Testland.`;
    state.answer = answer({ scope: "some_places", places: ["Testland"], quote: "These Terms apply to you if you live in Testland." });
    await findFacts("d1", "https://sample.test/terms", text);
    const region = state.updates.find((u) => "applies_to" in u.value)!.value;
    expect(region).toMatchObject({ applies_to: "Testland", region_quote: "These Terms apply to you if you live in Testland.", region_flag: null, region_by: "reader" });
  });
});

describe("a region from the address and the text, when a reading's facts are found (23 Dec 2026)", () => {
  const regionUpdate = () => state.updates.find((u) => "applies_to" in u.value)!;
  const SG = "Ride Terms. These terms are made under the laws of Singapore. Fares are in Singapore dollars. Disputes go to a court in Singapore.";

  it("tags terms under /sg/ written around Singapore, with no quote", async () => {
    await findFacts("d1", "https://www.ride.test/sg/terms/", SG);
    expect(regionUpdate().value).toMatchObject({ applies_to: "Singapore", region_by: "reader", region_quote: null, region_flag: null });
    expect(regionUpdate().guard).toBe("region_by.is.null,region_by.neq.person");
  });

  it("leaves no region when only the text names the place", async () => {
    await findFacts("d1", "https://www.ride.test/terms/", SG);
    expect(regionUpdate().value).toMatchObject({ applies_to: null, region_by: null });
  });

  it("keeps the places the document's own words prove, over the address", async () => {
    const text = `${SG} These Terms apply to you if you live in Malaysia.`;
    state.answer = answer({ scope: "some_places", places: ["Malaysia"], quote: "These Terms apply to you if you live in Malaysia." });
    await findFacts("d1", "https://www.ride.test/my/terms/", text);
    expect(regionUpdate().value).toMatchObject({ applies_to: "Malaysia", region_quote: "These Terms apply to you if you live in Malaysia." });
  });
});
