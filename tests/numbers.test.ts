import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_NUMBERS } from "@/lib/copy";

// Made up documents, members and counts only. No database is reached.
type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  // What someone signed out gets back from documents: the database leaves out Gambling and Adult for them.
  signedOut: null as Row[] | null,
  users: [] as { email_confirmed_at: string | null; created_at: string; email: string }[],
  viewer: null as { isAdmin: boolean } | null,
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("@/lib/supabase/server", () => {
  const from = (signedOut: boolean) => (table: string) => {
    let rows = [...((signedOut && table === "documents" ? state.signedOut : null) ?? state.tables[table] ?? [])];
    const q = {
      select: () => q,
      eq: (col: string, v: unknown) => ((rows = rows.filter((r) => r[col] === v)), q),
      gte: (col: string, v: string) => ((rows = rows.filter((r) => String(r[col]) >= v)), q),
      not: (col: string, op: string, v: unknown) => ((rows = rows.filter((r) => (op === "is" && v === null ? r[col] != null : true))), q),
      in: (col: string, list: unknown[]) => ((rows = rows.filter((r) => list.includes(r[col]))), q),
      order: (col: string, o?: { ascending?: boolean }) => {
        rows.sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (o?.ascending === false ? -1 : 1));
        return q;
      },
      limit: (n: number) => ((rows = rows.slice(0, n)), q),
      then: (ok: (v: unknown) => void) => ok({ data: rows, error: null }),
    };
    return q;
  };
  return {
    publicClient: () => ({ from: from(true) }),
    visitorClient: async () => ({ from: from(true) }),
    getViewer: async () => state.viewer,
    serverClient: () => ({
      from: from(false),
      auth: { admin: { listUsers: async () => ({ data: { users: state.users }, error: null }) } },
    }),
  };
});

const { windows, busiest, nextMilestone, firstVersion, moves, loadNumbers } = await import("@/lib/numbers");
const { default: NumbersPage } = await import("@/app/admin/numbers/page");

const NOW = new Date("2026-12-23T10:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

const doc = (id: string, commits: number, more: Row = {}) => ({
  id,
  slug: id,
  url: `https://${id}.test/terms`,
  replaces: null,
  company: id,
  title: "Terms",
  doc_type: "terms",
  industry: "Shopping",
  service_kind: "consumer",
  status: "done",
  awaiting_check: false,
  read_at: ago(48),
  created_at: ago(48),
  effective_on: null,
  parent: null,
  applies_to: null,
  clarity_measures: null,
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: i < commits ? "C" : "R" })),
  ...more,
});

const at = (seen_by: "public" | "all", document_id: string, place: number, shared = false) =>
  ({ seen_by, document_id, league: "consumer-terms" as const, place, shared });

beforeEach(() => Object.assign(state, { tables: {}, signedOut: null, users: [], viewer: { isAdmin: true } }));

describe("the numbers (23 Dec 2026)", () => {
  it("counts the last 24 hours, the last 7 days and all time, and skips a missing time", () => {
    expect(windows([ago(1), ago(30), ago(24 * 8), null, "not a time"], NOW)).toEqual({ day: 1, week: 2, all: 3 });
  });

  it("finds the busiest day in Singapore time, the earlier one when two are equal", () => {
    // 16:30 UTC is already the next day in Singapore.
    expect(busiest(["2026-12-20T16:30:00Z", "2026-12-21T01:00:00Z", "2026-12-22T01:00:00Z", "2026-12-22T02:00:00Z"])).toEqual({ day: "2026-12-21", count: 2 });
    expect(busiest([])).toBeNull();
  });

  it("names the next milestone", () => {
    expect(nextMilestone(41)).toBe(50);
    expect(nextMilestone(50)).toBe(100);
    expect(nextMilestone(0)).toBe(10);
  });

  it("follows a document back through its versions, and stops on a loop", () => {
    const replaces = new Map<string, string | null>([["v3", "v2"], ["v2", "v1"], ["v1", null], ["a", "b"], ["b", "a"]]);
    expect(firstVersion("v3", replaces)).toBe("v1");
    expect(["a", "b"]).toContain(firstVersion("a", replaces));
  });

  it("lists moves in each set, the largest first, across a new version, and leaves out a place that held", () => {
    const replaces = new Map<string, string | null>([["alpha-2", "alpha"]]);
    const then = [at("public", "alpha", 9), at("public", "bravo", 2), at("public", "charlie", 3), at("all", "alpha", 10)];
    const now = [at("public", "alpha-2", 2), at("public", "bravo", 4), at("public", "charlie", 3), at("all", "alpha-2", 3)];
    const list = moves(then, now, replaces);
    expect(list.map((m) => [m.seen_by, m.document_id, m.up])).toEqual([
      // Equal moves: the higher place now first.
      ["public", "alpha-2", 7],
      ["all", "alpha-2", 7],
      ["public", "bravo", -2],
    ]);
  });
});

describe("loading the numbers", () => {
  it("counts readings, members and views, Gambling and Adult included, and names what is new", async () => {
    state.tables = {
      documents: [
        doc("alpha", 6, { read_at: ago(2), created_at: ago(2) }),
        doc("bet", 7, { industry: "Gambling", read_at: ago(3), created_at: ago(3) }),
        doc("old", 4, { read_at: ago(5), created_at: ago(24 * 30) }),
        doc("old-2", 5, { replaces: "old", read_at: ago(4), created_at: ago(4) }),
        doc("waiting", 5, { status: "reading", read_at: null }),
      ],
      reading_log: [{ at: ago(2) }, { at: ago(100) }],
      over_18: [{ ticked_at: ago(1) }],
      document_views: [
        { document_id: "alpha", day: "2026-12-23", views: 4 },
        { document_id: "bet", day: "2026-12-21", views: 9 },
      ],
      league_places: [
        { day: "2026-12-16", ...at("public", "alpha", 3) },
        { day: "2026-12-23", ...at("public", "alpha", 1) },
      ],
    };
    state.signedOut = state.tables.documents.filter((d) => d.industry !== "Gambling");
    state.users = [
      { email: "one@example.test", email_confirmed_at: ago(1), created_at: ago(1) },
      { email: "two@example.test", email_confirmed_at: null, created_at: ago(1) },
      { email: "three@example.test", email_confirmed_at: ago(200), created_at: ago(200) },
    ];
    const n = await loadNumbers(NOW);
    expect(n.read).toEqual({ day: 4, week: 4, all: 4 });
    expect(n.readAdult).toEqual({ day: 1, week: 1, all: 1 });
    expect(n.runs).toEqual({ day: 1, week: 2, all: 2 });
    expect(n.members).toEqual({ day: 1, week: 1, all: 2 });
    expect(n.over18).toEqual({ day: 1, week: 1, all: 1 });
    expect(n.views).toEqual({ today: 4, week: 13 });
    // old is replaced by old-2, so three are ranked with Gambling, two without.
    expect(n.ranked).toEqual({ all: 3, public: 2 });
    expect(n.nextRead).toBe(10);
    expect(n.placesOn).toEqual({ then: "2026-12-16", now: "2026-12-23" });
    expect(n.moves.public.map((m) => [m.document_id, m.up])).toEqual([["alpha", 2]]);
    expect(n.viewed.map((v) => [v.id, v.views])).toEqual([["bet", 9], ["alpha", 4]]);
    // A new version, or an older document read again, is not new.
    expect(n.fresh.map((d) => d.id)).toEqual(["alpha", "bet"]);
  });

  it("gives scores by table, country and industry, as everyone sees them, from days that say which instructions made them", async () => {
    const kept = (day: string, id: string, score: number, version: string | null, seen_by = "public") => ({
      day,
      seen_by,
      document_id: id,
      league: "consumer-terms",
      place: 1,
      shared: false,
      score: String(score),
      version,
    });
    const ids = ["a", "b", "c", "d", "e"];
    state.tables = {
      documents: [
        ...ids.map((id) => doc(id, 4, { applies_to: id === "a" ? "Singapore, Malaysia" : "Singapore" })),
        doc("bet", 8, { industry: "Gambling" }),
      ],
      league_places: [
        // A day before versions were kept is never compared with.
        ...ids.map((id) => kept("2026-12-23", id, 10, null)),
        ...ids.map((id, i) => kept("2026-12-24", id, 40 + i, "event-8")),
        ...ids.map((id, i) => kept("2026-12-25", id, 50 + i, "event-8")),
        kept("2026-12-25", "bet", 100, "event-8", "all"),
      ],
    };
    const g = (await loadNumbers(NOW, (k) => `League ${k}`)).groups!;
    expect([g.then, g.now]).toEqual(["2026-12-24", "2026-12-25"]);
    expect(g.tables.map((s) => [s.name, s.n, s.median, s.change])).toEqual([
      ["All tables", 5, 52, 10],
      ["League consumer-terms", 5, 52, 10],
    ]);
    expect(g.countries.map((s) => [s.name, s.n])).toEqual([
      ["Singapore", 5],
      ["Malaysia", 1],
    ]);
    // Gambling is left out, as everyone sees the tables.
    expect(g.industries.map((s) => s.name)).toEqual(["Shopping"]);
  });

  it("names no country when a document's region is empty", async () => {
    const { countriesOf } = await import("@/lib/numbers");
    expect(countriesOf(null)).toEqual([ADMIN_NUMBERS.noCountry]);
    expect(countriesOf("singapore, the United States")).toEqual(["Singapore", "United States"]);
  });

  it("waits for two days of places before it shows a move", async () => {
    state.tables = { league_places: [{ day: "2026-12-23", ...at("public", "alpha", 1) }] };
    expect((await loadNumbers(NOW)).placesOn).toBeNull();
  });
});

describe("the numbers page", () => {
  it("is for admins only", async () => {
    state.viewer = null;
    await expect(NumbersPage()).rejects.toThrow("redirect /");
    state.viewer = { isAdmin: false };
    await expect(NumbersPage()).rejects.toThrow("redirect /");
  });

  it("shows the counts, the moves with shared places, and never a member's email", async () => {
    state.tables = {
      documents: [doc("alpha", 6, { read_at: ago(2), created_at: ago(2) }), doc("bravo", 4)],
      league_places: [
        { day: "2026-12-16", ...at("public", "alpha", 2) },
        { day: "2026-12-16", ...at("public", "bravo", 1) },
        { day: "2026-12-23", ...at("public", "alpha", 1) },
        { day: "2026-12-23", ...at("public", "bravo", 2, true) },
      ],
    };
    state.users = [{ email: "member@example.test", email_confirmed_at: ago(1), created_at: ago(1) }];
    const html = renderToStaticMarkup(await NumbersPage());
    expect(html).toContain(ADMIN_NUMBERS.rows.read);
    expect(html).toContain(ADMIN_NUMBERS.movesOn("16 December 2026", "23 December 2026"));
    expect(html).toContain("▲ 1");
    expect(html).toContain("▼ 1");
    expect(html).toContain(">=2<");
    expect(html).toContain(ADMIN_NUMBERS.sets.all);
    expect(html).toContain('href="/d/alpha"');
    expect(html).not.toContain("example.test");
    // Reading costs, with nothing logged this month.
    expect(html).toContain(ADMIN_NUMBERS.spend);
    expect(html).toContain(ADMIN_NUMBERS.spendRows.trials);
    expect(html).toContain("0 for US$0.00");
  });

  it("shows scores by group, with how to read them, once a day with versions is kept", async () => {
    const before = renderToStaticMarkup(await NumbersPage());
    expect(before).toContain(ADMIN_NUMBERS.groupsWait);
    state.tables = {
      documents: ["a", "b", "c", "d", "e"].map((id) => doc(id, 4)),
      league_places: ["a", "b", "c", "d", "e"].map((id, i) => ({
        day: "2026-12-25",
        seen_by: "public",
        document_id: id,
        league: "consumer-terms",
        place: 1,
        shared: false,
        score: 40 + i,
        version: "event-8",
      })),
    };
    const html = renderToStaticMarkup(await NumbersPage());
    expect(html).toContain(ADMIN_NUMBERS.groups);
    expect(html).toContain(ADMIN_NUMBERS.groupsOn("25 December 2026", null));
    for (const line of ADMIN_NUMBERS.groupsHow) expect(html).toContain(line.replace("'", "&#x27;"));
    expect(html).toContain(ADMIN_NUMBERS.groupSets.countries);
    expect(html).toContain(">42.0<");
    expect(html).not.toContain(ADMIN_NUMBERS.groupCols.change);
  });

  it("says moves wait for two days of places", async () => {
    const html = renderToStaticMarkup(await NumbersPage());
    expect(html).toContain(ADMIN_NUMBERS.movesWait);
    expect(html).toContain(ADMIN_NUMBERS.none);
  });
});

describe("reading costs", async () => {
  const { spend, monthStart } = await import("@/lib/numbers");
  // 25 December 2026, 10:00 in Singapore.
  const now = new Date("2026-12-25T02:00:00Z");

  it("sum today and this month in Singapore days, at list price", () => {
    const rows = [
      // 25 Dec in Singapore (late on 24 Dec in UTC): today.
      { at: "2026-12-24T17:00:00Z", input: 1_000_000, output: 100_000 },
      // 24 Dec in Singapore: this month, not today.
      { at: "2026-12-24T10:00:00Z", input: 500_000, output: 0 },
      // 30 Nov in Singapore: neither.
      { at: "2026-11-30T10:00:00Z", input: 9_000_000, output: 0 },
    ];
    const s = spend(rows, now);
    // Opus 5.5: US$4 a million in, US$20 a million out.
    expect(s.today).toEqual({ readings: 1, usd: 6 });
    expect(s.month).toEqual({ readings: 2, usd: 8 });
  });

  it("price each trial by its own AI", () => {
    const s = spend([{ at: "2026-12-25T01:00:00Z", model: "claude-sonnet-5-5", input: 1_000_000, output: 100_000 }], now);
    expect(s.today.usd).toBe(3);
  });

  it("start the month on the first in Singapore", () => {
    expect(monthStart(now)).toBe("2026-11-30T16:00:00.000Z");
  });

  it("show on the numbers page", () => {
    expect(ADMIN_NUMBERS.spendCell(3, 0.5)).toBe("3 for US$0.50");
  });
});
