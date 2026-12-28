import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up documents on .test hosts. Nothing is fetched and no database is reached.
const state = vi.hoisted(() => ({
  docs: [] as Record<string, unknown>[],
  // What someone signed out gets back: the database leaves out Gambling and Adult for them.
  signedOut: null as Record<string, unknown>[] | null,
  readError: null as { message: string } | null,
  saveError: null as { message: string } | null,
  calls: [] as [string, unknown][],
}));

vi.mock("@/lib/supabase/server", () => {
  const read = (signedOut: boolean) => () => {
    const q = {
      select: () => q,
      eq: () => q,
      order: () => q,
      then: (ok: (v: unknown) => void) => ok({ data: signedOut ? (state.signedOut ?? state.docs) : state.docs, error: state.readError }),
    };
    return q;
  };
  return {
    publicClient: () => ({ from: read(true) }),
    visitorClient: async () => ({ from: read(true) }),
    getViewer: async () => null,
    serverClient: () => ({
      from: read(false),
      rpc: async (name: string, args: unknown) => {
        state.calls.push([name, args]);
        return { error: state.saveError };
      },
    }),
  };
});
vi.mock("@/lib/not-read", () => ({ recheckOld: async () => 0 }));
vi.mock("@/lib/region-address", () => ({ regionsFromAddresses: async () => 0 }));
vi.mock("@/lib/delete-unseen", () => ({ deleteOrphans: async () => 0 }));
vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => false }));

const { placesOf, placesDay, recordPlaces } = await import("@/lib/places");
const { leagueFrom } = await import("@/lib/league");

// "commits" of the 8 points commit for you; the rest are reserved. No points at all is not ranked.
const doc = (id: string, commits: number | null, more: Record<string, unknown> = {}) => ({
  id,
  slug: id,
  url: `https://${id}.test/terms`,
  replaces: null,
  company: id,
  title: "Terms",
  doc_type: "terms",
  industry: "Shopping",
  service_kind: "consumer",
  read_at: "2026-12-20T00:00:00Z",
  effective_on: null,
  parent: null,
  applies_to: null,
  clarity_measures: null,
  points: commits === null ? [] : Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: i < commits ? "C" : "R" })),
  ...more,
});

beforeEach(() => Object.assign(state, { docs: [], signedOut: null, readError: null, saveError: null, calls: [] }));

describe("the places of the day (23 Dec 2026)", () => {
  it("gives each ranked document its league, place and score, with shared places marked", () => {
    const docs = [
      doc("alpha", 6),
      doc("bravo", 4),
      doc("charlie", 4),
      doc("delta", null),
      doc("echo", 2, { doc_type: "privacy" }),
      doc("foxtrot", 8, { service_kind: "business" }),
    ];
    const rows = placesOf(leagueFrom(docs as never, false).leagues, "public");
    const at = (document_id: string, league: string, place: number, shared: boolean, score: number) =>
      ({ seen_by: "public", document_id, league, place, shared, score, version: null });
    expect(rows).toEqual(
      expect.arrayContaining([
        at("alpha", "consumer-terms", 1, false, 75),
        at("bravo", "consumer-terms", 2, true, 50),
        at("charlie", "consumer-terms", 2, true, 50),
        at("echo", "consumer-privacy", 1, false, 25),
        at("foxtrot", "business-terms", 1, false, 100),
      ]),
    );
    // A document that is not ranked has no place.
    expect(rows).toHaveLength(5);
  });

  it("keeps two sets: Gambling and Adult take places in all, and none in public", () => {
    const docs = [doc("alpha", 4), doc("bet", 7, { industry: "Gambling" }), doc("night", 6, { industry: "Adult" }), doc("kept", 8, { industry: "Held" })];
    expect(placesOf(leagueFrom(docs as never, false).leagues, "public")).toEqual([
      { seen_by: "public", document_id: "alpha", league: "consumer-terms", place: 1, shared: false, score: 50, version: null },
    ]);
    // A held document takes no place in either set.
    expect(placesOf(leagueFrom(docs as never, true).leagues, "all")).toEqual([
      { seen_by: "all", document_id: "bet", league: "consumer-terms", place: 1, shared: false, score: 87.5, version: null },
      { seen_by: "all", document_id: "night", league: "consumer-terms", place: 2, shared: false, score: 75, version: null },
      { seen_by: "all", document_id: "alpha", league: "consumer-terms", place: 3, shared: false, score: 50, version: null },
    ]);
  });

  it("dates the day in Singapore time", () => {
    expect(placesDay(new Date("2026-12-22T15:59:00Z"))).toBe("2026-12-22");
    expect(placesDay(new Date("2026-12-22T16:01:00Z"))).toBe("2026-12-23");
  });

  it("saves both sets in one call, with the instructions behind each score: public as someone signed out reads them, all with the server key", async () => {
    state.docs = [doc("alpha", 6, { prompt_version: "event-8" }), doc("bravo", 4), doc("bet", 8, { industry: "Gambling" })];
    state.signedOut = [doc("alpha", 6, { prompt_version: "event-8" }), doc("bravo", 4)];
    expect(await recordPlaces(new Date("2026-12-22T19:00:00Z"))).toEqual({ public: 2, all: 3 });
    expect(state.calls).toEqual([
      [
        "record_places",
        {
          p_day: "2026-12-23",
          p_rows: [
            { seen_by: "public", document_id: "alpha", league: "consumer-terms", place: 1, shared: false, score: 75, version: "event-8" },
            { seen_by: "public", document_id: "bravo", league: "consumer-terms", place: 2, shared: false, score: 50, version: null },
            { seen_by: "all", document_id: "bet", league: "consumer-terms", place: 1, shared: false, score: 100, version: null },
            { seen_by: "all", document_id: "alpha", league: "consumer-terms", place: 2, shared: false, score: 75, version: "event-8" },
            { seen_by: "all", document_id: "bravo", league: "consumer-terms", place: 3, shared: false, score: 50, version: null },
          ],
        },
      ],
    ]);
  });

  it("says so when the documents cannot be read or the places cannot be saved", async () => {
    state.readError = { message: "made up" };
    await expect(recordPlaces()).rejects.toThrow("Places failed");
    expect(state.calls).toEqual([]);
    state.readError = null;
    state.saveError = { message: "made up" };
    await expect(recordPlaces()).rejects.toThrow("Places not saved");
  });
});

describe("the nightly job keeps the places", () => {
  const run = async () => {
    const { GET } = await import("@/app/api/change-check/route");
    const old = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "made-up-secret";
    try {
      return await (await GET(new Request("https://x.test/api/change-check", { headers: { authorization: "Bearer made-up-secret" } }))).json();
    } finally {
      if (old === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = old;
    }
  };

  it("records them even while readings are off", async () => {
    state.docs = [doc("alpha", 6)];
    expect(await run()).toEqual({ off: true, places: { public: 1, all: 1 }, notRead: 0, regions: 0, orphans: 0, indexNow: { off: true } });
    expect(state.calls.map(([name]) => name)).toEqual(["record_places"]);
  });

  it("goes on with the rest of the night when the places fail", async () => {
    state.saveError = { message: "made up" };
    expect(await run()).toEqual({ off: true, places: null, notRead: 0, regions: 0, orphans: 0, indexNow: { off: true } });
  });
});
