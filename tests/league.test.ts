import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ visitorClient: vi.fn() }));
const { leagueOf, MIN_FOR_MEDIAN, PAGE, placeAll, readView, splitLeagues, visibleRows } = await import("@/lib/league");

// Made up documents: no real company, no fetched text.
let n = 0;
const doc = (company: string, value: number, doc_type: "terms" | "privacy" = "terms", service_kind: string | null = "consumer") => ({
  id: `id-${++n}`,
  company,
  title: doc_type === "terms" ? "Terms" : "Privacy",
  doc_type,
  service_kind,
  score: { value, ranked: true },
});

describe("places", () => {
  const rows = placeAll([doc("Zeta", 70), doc("Alpha", 70), doc("Mid", 80), doc("Low", 40), doc("Beta", 70)]);

  it("puts the highest score first", () => {
    expect(rows.map((d) => d.company)).toEqual(["Mid", "Alpha", "Beta", "Zeta", "Low"]);
  });

  it("gives equal scores one shared place, listed by name", () => {
    expect(rows.map((d) => [d.rank, d.shared])).toEqual([
      [1, false],
      [2, true],
      [2, true],
      [2, true],
      [5, false],
    ]);
  });

  it("places a large league quickly", () => {
    const many = Array.from({ length: 20000 }, (_, i) => doc(`Many ${i}`, Math.round((i % 1000) / 10) / 1));
    const started = performance.now();
    const placed = placeAll(many);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(placed[0].rank).toBe(1);
    expect(placed.at(-1)!.rank).toBe(20000 - placed.filter((d) => d.score.value === placed.at(-1)!.score.value).length + 1);
  });

  it("leaves out a document without enough points", () => {
    const broken = { ...doc("Broken", 90), score: { value: 90, ranked: false } };
    expect(placeAll([broken, doc("Fine", 50)]).map((d) => d.company)).toEqual(["Fine"]);
  });
});

describe("leagues", () => {
  const docs = [
    doc("C1", 60),
    doc("C2", 50, "terms", null),
    doc("P1", 70, "privacy"),
    doc("B1", 40, "terms", "business"),
    doc("B2", 30, "privacy", "business"),
  ];
  const leagues = splitLeagues(docs);

  it("puts every document in exactly one league", () => {
    const placed = Object.values(leagues).flatMap((l) => l.rows.map((d) => d.id));
    expect(placed.sort()).toEqual(docs.map((d) => d.id).sort());
  });

  it("reads a document with no audience as a consumer document", () => {
    expect(leagueOf({ service_kind: null, doc_type: "terms" })).toBe("consumer-terms");
    expect(leagues["consumer-terms"].rows.map((d) => d.company)).toEqual(["C1", "C2"]);
  });

  it("gives each league its own places", () => {
    expect(leagues["business-terms"].rows[0].rank).toBe(1);
    expect(leagues["consumer-privacy"].rows[0].rank).toBe(1);
  });

  it("gives a median only from five documents", () => {
    expect(MIN_FOR_MEDIAN).toBe(5);
    expect(leagues["consumer-terms"].median).toBeNull();
    const five = splitLeagues([10, 20, 30, 40, 50].map((v) => doc(`D${v}`, v)));
    expect(five["consumer-terms"].median).toBe(30);
  });
});

describe("the address", () => {
  it("defaults to consumer terms, highest first, 20 rows", () => {
    // Pin moved 1 Jan 2027: the view carries the board, companies unless the address asks for documents.
    expect(readView({})).toEqual({ audience: "consumer", kind: "terms", order: "desc", show: PAGE, by: "companies" });
    expect(readView({ by: "documents" }).by).toBe("documents");
    expect(PAGE).toBe(20);
  });

  it("reads a valid league, order and show", () => {
    expect(readView({ for: "business", kind: "privacy", order: "asc", show: "40" })).toEqual({
      audience: "business",
      kind: "privacy",
      order: "asc",
      show: 40,
      by: "companies",
    });
  });

  it.each([
    [{ for: "admins" }],
    [{ kind: "casino" }],
    [{ order: "random" }],
    [{ for: ["business", "consumer"] }],
    [{ show: "-20" }],
    [{ show: "1e9" }],
    [{ show: "__proto__" }],
  ])("falls back to the default for %j", (params) => {
    const view = readView(params);
    expect(view.audience).toBe("consumer");
    expect(view.kind).toBe("terms");
    expect(view.order).toBe("desc");
    expect(view.show).toBe(PAGE);
  });

  it("rounds show up to whole pages and never below one", () => {
    expect(readView({ show: "0" }).show).toBe(20);
    expect(readView({ show: "21" }).show).toBe(40);
    expect(readView({ show: "99999" }).show).toBe(100000);
  });
});

describe("visible rows", () => {
  const league = splitLeagues(Array.from({ length: 45 }, (_, i) => doc(`D${String(i).padStart(2, "0")}`, i + 1)))["consumer-terms"];

  it("shows 20, then says there are more", () => {
    const { rows, more } = visibleRows(league, { order: "desc", show: 20 });
    expect(rows).toHaveLength(20);
    expect(rows[0].rank).toBe(1);
    expect(more).toBe(true);
  });

  it("stops at the league's size", () => {
    const { rows, more } = visibleRows(league, { order: "desc", show: 60 });
    expect(rows).toHaveLength(45);
    expect(more).toBe(false);
  });

  it("lists a shared place by name in either order", () => {
    const tied = splitLeagues([doc("Bravo", 50), doc("Alpha", 50), doc("Top", 90)])["consumer-terms"];
    expect(visibleRows(tied, { order: "asc", show: 20 }).rows.map((d) => d.company)).toEqual(["Alpha", "Bravo", "Top"]);
    expect(visibleRows(tied, { order: "desc", show: 20 }).rows.map((d) => d.company)).toEqual(["Top", "Alpha", "Bravo"]);
  });

  it("flips the order for lowest first but keeps the places", () => {
    const { rows } = visibleRows(league, { order: "asc", show: 20 });
    expect(rows[0].rank).toBe(45);
    expect(rows[0].score.value).toBe(1);
  });
});
