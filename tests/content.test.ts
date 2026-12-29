import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentSummary, contentTables, tableFromFile, toCsv, viewsOf, type ContentDoc, type ContentInput } from "@/lib/content";
import { ADMIN_CONTENT as C } from "@/lib/copy";
import type { NotReadDoc } from "@/lib/not-read";
import type { Label } from "@/lib/questions";

// Made up documents only: no real company's reading, no fetched text.
const pts = (label: Label, quote = "We keep it.") =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, label, quotes: [{ text: `${quote} ${n}`, section: `S${n}` }, { text: "Also this.", section: null }] }));
let id = 0;
const doc = (over: Partial<ContentDoc> = {}): ContentDoc =>
  ({
    id: `id-${++id}`,
    slug: `doc-${id}`,
    url: `https://example${id}.test/terms`,
    replaces: null,
    company: `Company ${id}`,
    title: null,
    doc_type: "terms",
    industry: "Messaging",
    service_kind: "consumer",
    read_at: "2026-12-20T02:00:00Z",
    effective_on: null,
    parent: null,
    applies_to: null,
    clarity_measures: null,
    prompt_version: "v1",
    kind: "main",
    checked_at: null,
    points: pts("C"),
    ...over,
  }) as ContentDoc;

const base = (over: Partial<ContentInput> = {}): ContentInput => ({ docs: [], views: [], places: [], notRead: [], today: "2026-12-29", base: "https://termsrank.com", ...over });
const table = (t: ReturnType<typeof contentTables>, key: string) => t.find((x) => x.key === key)!;
const col = (t: ReturnType<typeof contentTables>[number], name: string) => t.cols.indexOf(name);

describe("the admin content page (the PO, 29 Dec 2026)", () => {
  it("lists what the public sees, and leaves Gambling and Adult out", () => {
    const a = doc({ company: "Alpha" });
    const g = doc({ company: "Betting Co", industry: "Gambling" });
    const x = doc({ company: "Adult Co", industry: "Adult" });
    const t = contentTables(base({ docs: [a, g, x] }));
    const docs = table(t, "documents");
    expect(docs.rows.map((r) => r[1])).toEqual(["Alpha"]);
    expect(table(t, "points").rows.every((r) => r[1] === "Alpha")).toBe(true);
  });

  it("shows public rows only, and leaves out a document under a dispute hold", () => {
    const main = doc({ company: "Main" });
    const extra = doc({ company: "Extra", kind: "add_on", points: pts("X") });
    const held = doc({ company: "Disputed" });
    const places = [
      { day: "2026-12-22", document_id: held.id, league: "consumer-terms" as const, place: 2, score: 80, version: "v1" },
      { day: "2026-12-29", document_id: held.id, league: "consumer-terms" as const, place: 1, score: 100, version: "v1" },
    ];
    const t = contentTables(base({ docs: [main, extra, held], places, disputed: new Set([held.id]) }));
    expect(table(t, "documents").rows.map((r) => r[1])).toEqual(["Main"]);
    expect(table(t, "points").rows.some((r) => r[1] !== "Main")).toBe(false);
    expect(table(t, "changes").rows).toEqual([]);
  });

  it("keeps a newer version of a disputed document out too", () => {
    const old = doc({ company: "Held Co", effective_on: "2026-01-01" });
    const fresh = doc({ company: "Held Co", replaces: old.id });
    const t = contentTables(base({ docs: [old, fresh], disputed: new Set([old.id]) }));
    expect(table(t, "documents").rows).toEqual([]);
  });

  it("keeps the version in force out when only its newer version is disputed", () => {
    const now = doc({ company: "Family Co" });
    const next = doc({ company: "Family Co", replaces: now.id, effective_on: "2099-01-01" });
    const t = contentTables(base({ docs: [now, next], disputed: new Set([next.id]) }));
    expect(table(t, "documents").rows).toEqual([]);
    expect(table(t, "upcoming").rows).toEqual([]);
  });

  it("gives each document its place, table size, status, link and checked mark, with one ID across tables", () => {
    const hi = doc({ company: "High", points: pts("C"), checked_at: "2026-12-21T00:00:00Z" });
    const lo = doc({ company: "Low", points: pts("R") });
    const soon = doc({ company: "Soon", effective_on: "2099-01-05" });
    const t = contentTables(base({ docs: [hi, lo, soon] }));
    const d = table(t, "documents");
    const row = (name: string) => d.rows.find((r) => r[1] === name)!;
    expect(row("High")[col(d, C.cols.place)]).toBe(1);
    expect(row("Low")[col(d, C.cols.place)]).toBe(2);
    expect(row("High")[col(d, C.cols.of)]).toBe(2);
    expect(row("High")[col(d, C.cols.status)]).toBe(C.status.ranked);
    expect(row("Soon")[col(d, C.cols.status)]).toBe(C.status.upcoming);
    expect(row("Soon")[col(d, C.cols.place)]).toBeNull();
    expect(row("High")[col(d, C.cols.checked)]).toBe(C.yes);
    expect(row("Low")[col(d, C.cols.checked)]).toBe(C.no);
    expect(row("High")[col(d, C.cols.page)]).toBe(`https://termsrank.com/d/${hi.slug}`);
    expect(row("High")[col(d, C.cols.readOn)]).toBe("2026-12-20");
    // The score as the site writes it, whole scores with their ".0".
    expect(row("High")[col(d, C.cols.score)]).toBe("100.0");
    expect(row("High")[0]).toBe(hi.slug);
    expect(table(t, "points").rows.filter((r) => r[0] === hi.slug)).toHaveLength(8);
  });

  it("uses the public site's clock for what is upcoming, and the page's own count of points scored", () => {
    // A privacy policy is expected to answer points 1 to 4, so points 6 to 8 not found leave it scored on 5.
    const d = doc({ company: "Tomorrow", doc_type: "privacy", effective_on: "2099-12-30", points: [...pts("C").slice(0, 5), ...pts("X").slice(5)] });
    const t = table(contentTables(base({ docs: [d], today: "2099-12-30", utcToday: "2099-12-29" })), "documents");
    expect(t.rows[0][col(t, C.cols.status)]).toBe(C.status.upcoming);
    expect(t.rows[0][col(t, C.cols.answered)]).toBe(5);
  });

  it("lists the most viewed this week first", () => {
    const quiet = doc({ company: "Quiet" });
    const busy = doc({ company: "Busy" });
    const views = [{ document_id: busy.id, day: "2026-12-28", views: 9 }];
    expect(table(contentTables(base({ docs: [quiet, busy], views })), "documents").rows.map((r) => r[1])).toEqual(["Busy", "Quiet"]);
  });

  it("counts views over 1, 7 and 28 days, today included", () => {
    const v = viewsOf(
      [
        { document_id: "a", day: "2026-12-29", views: 2 },
        { document_id: "a", day: "2026-12-23", views: 3 },
        { document_id: "a", day: "2026-12-22", views: 5 },
        { document_id: "a", day: "2026-12-02", views: 7 },
        { document_id: "a", day: "2026-12-01", views: 100 },
      ],
      "2026-12-29",
    );
    expect(v.get("a")).toEqual([2, 5, 17]);
  });

  it("gives each point its answer, marks and first quote, and no marks for an unsteady point", () => {
    const d = doc({ points: [{ n: 1, label: "CC", quotes: [{ text: "First.", section: "1.2" }, { text: "Second.", section: null }] }, { n: 2, label: "U", quotes: [] }] });
    const p = table(contentTables(base({ docs: [d] })), "points");
    const one = p.rows.find((r) => r[3] === 1)!;
    expect(one.slice(5)).toEqual(["In your favour, with exceptions", 75, "First.", "1.2", 1]);
    const two = p.rows.find((r) => r[3] === 2)!;
    expect(two[col(p, C.cols.marks)]).toBeNull();
    expect(p.rows.find((r) => r[3] === 3)![col(p, C.cols.answer)]).toBeNull();
  });

  it("shows what moved, and why", () => {
    const a = doc({ company: "Mover" });
    const b = doc({ company: "Other" });
    const places = [
      { day: "2026-12-22", document_id: a.id, league: "consumer-terms" as const, place: 2, score: 80, version: "v1" },
      { day: "2026-12-22", document_id: b.id, league: "consumer-terms" as const, place: 1, score: 90, version: "v1" },
      { day: "2026-12-29", document_id: a.id, league: "consumer-terms" as const, place: 1, score: 100, version: "v1" },
      { day: "2026-12-29", document_id: b.id, league: "consumer-terms" as const, place: 2, score: 90, version: "v1" },
    ];
    const ch = table(contentTables(base({ docs: [a, b], places })), "changes");
    const row = (name: string) => ch.rows.find((r) => r[1] === name)!;
    expect(row("Mover").slice(4)).toEqual([C.window(7), "2026-12-22", 2, 1, 80, 100, C.why.score]);
    expect(row("Other")[col(ch, C.cols.why)]).toBe(C.why.others);
    // Both windows start on the same kept day here, so each move is listed once.
    expect(ch.rows).toHaveLength(2);
  });

  it("calls it a method change only when both days say which instructions made the score", () => {
    const a = doc({ company: "Old row" });
    const b = doc({ company: "New method" });
    const places = [
      { day: "2026-12-01", document_id: a.id, league: "consumer-terms" as const, place: 3, score: 80, version: null },
      { day: "2026-12-01", document_id: b.id, league: "consumer-terms" as const, place: 1, score: 90, version: "v1" },
      { day: "2026-12-22", document_id: a.id, league: "consumer-terms" as const, place: 3, score: 80, version: null },
      { day: "2026-12-22", document_id: b.id, league: "consumer-terms" as const, place: 1, score: 90, version: "v1" },
      { day: "2026-12-29", document_id: a.id, league: "consumer-terms" as const, place: 2, score: 80, version: "v2" },
      { day: "2026-12-29", document_id: b.id, league: "consumer-terms" as const, place: 1, score: 95, version: "v2" },
    ];
    const ch = table(contentTables(base({ docs: [a, b], places })), "changes");
    const why = (name: string, w: number) => ch.rows.find((r) => r[1] === name && r[4] === C.window(w))![col(ch, C.cols.why)];
    expect(why("Old row", 7)).toBe(C.why.others);
    expect(why("Old row", 28)).toBe(C.why.others);
    expect(why("New method", 7)).toBe(C.why.method);
    expect(why("New method", 28)).toBe(C.why.method);
  });

  it("flags terms starting within 14 days", () => {
    const near = doc({ company: "Near", effective_on: "2099-01-08" });
    const far = doc({ company: "Far", effective_on: "2099-03-01" });
    // Far-off dates, so the site's own clock (lib/dates.ts) agrees on any day the tests run.
    const up = table(contentTables(base({ docs: [far, near], utcToday: "2098-12-29" })), "upcoming");
    expect(up.rows.map((r) => r[1])).toEqual(["Near", "Far"]);
    expect(up.rows[0].slice(3, 6)).toEqual(["2099-01-08", 10, C.yes]);
    expect(up.rows[1][5]).toBe(C.no);
  });

  it("lists the pages we can't read, newest first, with looks and the signed reason", () => {
    const nr = (over: Partial<NotReadDoc>): NotReadDoc => ({
      id: "n",
      slug: "nr",
      url: "https://refuser.test/terms",
      company: "Refuser",
      doc_type: "terms",
      status: "failed",
      error: null,
      created_at: "2026-12-27T00:00:00Z",
      industry: "Shopping",
      site_refused: true,
      refusal_reason: "robots_all",
      refusal_rule: null,
      refusal_others: null,
      refusal_checked_at: "2026-12-28T00:00:00Z",
      lookups: 4,
      ...over,
    });
    const list = [nr({}), nr({ slug: "old", company: "Old", created_at: "2026-11-01T00:00:00Z" }), nr({ slug: "bet", company: "Bet", industry: "Gambling" })];
    const t = table(contentTables(base({ notRead: list })), "notRead");
    expect(t.rows.map((r) => r[1])).toEqual(["Refuser", "Old"]);
    expect(t.rows[0].slice(4, 8)).toEqual(["It asks all machines not to read that page.", 4, "2026-12-27", C.yes]);
    expect(t.rows[1][7]).toBe(C.no);
  });
});

describe("the CSV files", () => {
  it("quote what they must, open in Excel as UTF-8, and never run a cell as a formula", () => {
    const csv = toCsv({ cols: ["A", "B"], rows: [["x, y", 'say "hi"'], ["=SUM(A1)", null], ["-1 point", 3]] });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"x, y","say ""hi"""');
    expect(csv).toContain("'=SUM(A1),");
    expect(csv).toContain("'-1 point,3");
  });

  it("are named by table, and an unknown name is refused", () => {
    expect(tableFromFile("documents.csv")).toBe("documents");
    expect(tableFromFile("eight-points.csv")).toBe("points");
    expect(tableFromFile("pages-we-cant-read.csv")).toBe("notRead");
    expect(tableFromFile("members.csv")).toBeNull();
  });

  it("go only to admins, and the page sends anyone else away", () => {
    const route = readFileSync("app/admin/content/[file]/route.ts", "utf8");
    expect(route).toMatch(/if \(!viewer\?\.isAdmin \|\| !key\) return new Response\("Not found", \{ status: 404 \}\)/);
    expect(route).toContain('"cache-control": "private, no-store"');
    const page = readFileSync("app/admin/content/page.tsx", "utf8");
    expect(page).toContain('if (!viewer?.isAdmin) redirect("/");');
  });

  it("read only columns the public key may read, and never an email", () => {
    const src = readFileSync("lib/content.ts", "utf8");
    expect(src).toContain("publicClient().from(\"documents\")");
    expect(src).not.toMatch(/\.email\b|auth\.admin|listUsers|from\("admins"\)|allowances/);
  });

  it("are linked from the admin pages", () => {
    expect(readFileSync("app/admin/page.tsx", "utf8")).toContain('<Link href="/admin/content">{ADMIN_CONTENT.link}</Link>');
    expect(readFileSync("app/admin/numbers/page.tsx", "utf8")).toContain('<Link href="/admin/content">{ADMIN_CONTENT.link}</Link>');
  });
});

describe("the shorter content page (the PO, 29 Dec 2026)", () => {
  const mk = (company: string, then: number, now: number, s1 = 90, s2 = 90, v1 = "v1", v2 = "v1") => {
    const d = doc({ company });
    return {
      d,
      p: [
        { day: "2026-12-22", document_id: d.id, league: "consumer-terms" as const, place: then, score: s1, version: v1 },
        { day: "2026-12-29", document_id: d.id, league: "consumer-terms" as const, place: now, score: s2, version: v2 },
      ],
    };
  };

  it("lists the biggest moves first, and shows on the page only the moves worth a post", () => {
    const small = mk("Small", 5, 4);
    const big = mk("Big", 9, 2);
    const scored = mk("Scored", 3, 3, 80, 85);
    const t = contentTables(base({ docs: [small.d, big.d, scored.d], places: [...small.p, ...big.p, ...scored.p] }));
    const ch = table(t, "changes");
    expect(ch.rows.map((r) => r[1])).toEqual(["Big", "Small", "Scored"]);
    expect(ch.pageRows!.map((r) => r[1])).toEqual(["Big", "Scored"]);
  });

  it("sums up what to post about at the top, from the tables themselves", () => {
    const big = mk("Big", 9, 2);
    const soon = doc({ company: "Soon", effective_on: "2099-01-05" });
    const t = contentTables(base({ docs: [big.d, soon], places: big.p, utcToday: "2098-12-29", views: [{ document_id: big.d.id, day: "2026-12-28", views: 4 }] }));
    expect(contentSummary(t)).toEqual({ soon: 1, newDenied: 0, moved: 1, top: "Big Terms of service" });
    expect(C.summary(contentSummary(t))).toBe("1 document takes effect within 14 days · 0 new pages we can't read this week · 1 moved 3 or more places this week · Most viewed this week: Big Terms of service");
  });

  it("shows the place as one column, the top documents first, and links to every row", () => {
    const t = table(contentTables(base({ docs: [doc()] })), "documents");
    expect(t.show).toContainEqual([col(t, C.cols.place), col(t, C.cols.of)]);
    expect(C.placeOf(3, 59)).toBe("3 of 59");
    const page = readFileSync("app/admin/content/page.tsx", "utf8");
    expect(page).toContain('href="/admin/content?all=documents#documents"');
    expect(page).toContain("t.rows.slice(0, TOP_DOCUMENTS)");
    expect(page).toContain("{C.smaller(left)}");
  });

  it("in a quiet week shows no empty table of changes, only where the small moves are", () => {
    const small = mk("Small", 5, 4);
    const ch = table(contentTables(base({ docs: [small.d], places: small.p })), "changes");
    expect(ch.rows).toHaveLength(1);
    expect(ch.pageRows).toHaveLength(0);
    const page = readFileSync("app/admin/content/page.tsx", "utf8");
    expect(page).toContain("!pageRows.length ? (");
    expect(page).toContain("{C.quiet} {C.smaller(left)}");
    expect(C.rules[0]).toBe("Gambling and Adult are left out.");
  });
});
