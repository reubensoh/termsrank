import { ADMIN_CONTENT as C, NOT_READ } from "./copy";
import { isUpcoming, todayUtc } from "./dates";
import { audienceOf, kindOrTitle, kindWords, leagueFrom, shownScore, type LeagueKey, type LeagueRow } from "./league";
import { loadNotRead, shownTo, type NotReadDoc, type NotReadReason } from "./not-read";
import { countriesOf, firstVersion, singaporeDay } from "./numbers";
import { POINTS, VALUE, labelWords, type DocType, type Label } from "./questions";
import { shareOf } from "./share";
import { siteUrl } from "./site-url";
import { siteOf } from "./sites";
import { publicClient, serverClient } from "./supabase/server";

// The content page (the PO, 29 Dec 2026): admins only, read only. What the public sees, laid out so the team (and
// the intern's own tools) can choose what to post: every document with its score, place and views, its eight points,
// what moved, what is coming, and the pages we can't read. Gambling and Adult are left out, as the posting brief says.
// Only what the public already sees, plus page view counts per document and day: nothing that names or counts a person
// (no emails, ids, member keys, who asked or who checked), since these files end up on laptops and in other tools.

const DAY = 86_400_000;
export const SOON_DAYS = 14;
export const NEW_DAYS = 7;
export const CHANGE_WINDOWS = [7, 28] as const;
export const BIG_MOVE = 3; // places
export const TOP_DOCUMENTS = 20; // rows the page shows before "Show all"

export type Cell = string | number | null;
export type TableKey = keyof typeof C.tables;
// show: the columns the page shows, by index; a pair shows "3 of 59" in one column. pageRows: the rows the page shows
// when they are fewer than the CSV's (every row stays in the CSV).
export type Shown = number | [number, number];
export type Table = { key: TableKey; title: string; about: string; cols: string[]; rows: Cell[][]; show: Shown[] | null; pageRows?: Cell[][] };
export const TABLE_KEYS: TableKey[] = ["documents", "points", "changes", "upcoming", "notRead"];

type Quote = { text?: string | null; section?: string | null };
type Point = { n: number; label: Label; quotes?: Quote[] | null };
export type ContentDoc = Omit<LeagueRow, "points"> & { checked_at?: string | null; points: Point[] };
export type ViewRow = { document_id: string; day: string; views: number };
export type PlaceRow = { day: string; document_id: string; league: LeagueKey; place: number; score: number | string; version: string | null };
// today: the Singapore day, as views and places store days. utcToday: the public site's clock for when a document
// takes effect (lib/dates.ts), so this page and the site agree on what is upcoming.
export type ContentInput = {
  docs: ContentDoc[];
  views: ViewRow[];
  places: PlaceRow[];
  notRead: NotReadDoc[];
  today: string;
  utcToday?: string;
  base: string;
  disputed?: Set<string>;
};

// Days as YYYY-MM-DD, counted in whole days.
export const dayMinus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
const day = (t: string | null | undefined) => (t ? singaporeDay(t) : null);
const yesNo = (b: boolean) => (b ? C.yes : C.no);
const tableName = (k: LeagueKey) => `${C.audience[k.startsWith("business") ? "business" : "consumer"]} ${kindWords(k.endsWith("privacy") ? "privacy" : "terms").toLowerCase()}`;

// Views on the last day, the last 7 and the last 28, today included.
export function viewsOf(rows: ViewRow[], today: string) {
  const out = new Map<string, [number, number, number]>();
  for (const r of rows) {
    const age = daysBetween(r.day, today);
    if (age < 0 || age >= 28) continue;
    const v = out.get(r.document_id) ?? [0, 0, 0];
    if (age < 1) v[0] += r.views;
    if (age < 7) v[1] += r.views;
    v[2] += r.views;
    out.set(r.document_id, v);
  }
  return out;
}

export function contentTables(input: ContentInput): Table[] {
  const utc = input.utcToday ?? todayUtc();
  const { all, docs, upcoming, leagues } = leagueFrom(input.docs as unknown as LeagueRow[], false);
  const extra = new Map<string, ContentDoc>(input.docs.map((d) => [d.id, d]));
  const placed = new Map<string, { rank: number; of: number; median: number | null }>();
  for (const l of Object.values(leagues)) for (const r of l.rows) placed.set(r.id, { rank: r.rank, of: l.rows.length, median: l.median });
  const link = (slug: string) => `${input.base}/d/${slug}`;
  // Public rows only, by the same test as the sitemap and the share card: a reading that isn't public can never
  // become a post. A document under a dispute hold is left out too.
  // A dispute covers the whole family of versions, older and newer: every version traced back to the same first one.
  const chain = new Map(all.map((d) => [d.id, d.replaces ?? null]));
  const heldFamilies = new Set([...(input.disputed ?? [])].map((id) => firstVersion(id, chain)));
  const underDispute = (id: string) => heldFamilies.has(firstVersion(id, chain));
  const isPublic = (d: (typeof all)[number]) =>
    !underDispute(d.id) && !!shareOf({ ...d, status: "done", awaiting_check: false, checked_at: extra.get(d.id)?.checked_at ?? null } as Parameters<typeof shareOf>[0]);
  // Busiest first, so the pages people read most lead the list; then by name.
  const views = viewsOf(input.views, input.today);
  const seen = (id: string) => views.get(id)?.[1] ?? 0;
  const shown = [...docs, ...upcoming].filter(isPublic).sort((a, b) => seen(b.id) - seen(a.id) || a.company.localeCompare(b.company, "en-GB") || a.id.localeCompare(b.id));
  const shownIds = new Set(shown.map((d) => d.id));

  const documents = shown.map((d) => {
    const p = placed.get(d.id);
    const v = views.get(d.id) ?? [0, 0, 0];
    const status = isUpcoming(d, utc) ? C.status.upcoming : p ? C.status.ranked : C.status.unranked;
    return [
      d.slug,
      d.company,
      kindOrTitle(d),
      C.audience[audienceOf(d)],
      kindWords(d.doc_type),
      (d.industry ?? "").trim() || null,
      countriesOf(d.applies_to).join(", "),
      // Written as the site writes it ("18.0"), so a post copied from here matches the page.
      shownScore(d),
      d.clarity ?? null,
      d.score.applying,
      status,
      p?.rank ?? null,
      p?.of ?? null,
      p?.median ?? null,
      d.effective_on ?? null,
      day(d.read_at),
      yesNo(!!extra.get(d.id)?.checked_at),
      v[0],
      v[1],
      v[2],
      link(d.slug),
      d.url,
    ];
  });

  const points = shown.flatMap((d) =>
    POINTS.map(({ n, short }) => {
      const p = (extra.get(d.id)?.points ?? []).find((x) => x.n === n);
      const quotes = (p?.quotes ?? []).filter((q) => q?.text);
      return [
        d.slug,
        d.company,
        kindOrTitle(d),
        n,
        short,
        p ? labelWords(p.label, n) : null,
        p && p.label !== "U" ? Math.round(VALUE[p.label] * 100) : null,
        quotes[0]?.text ?? null,
        quotes[0]?.section ?? null,
        Math.max(0, quotes.length - 1),
      ];
    }),
  );

  // What moved: each document's place and score on the last day kept, against the first day kept in each window.
  // A document is followed through its versions, so a new version is a move, not a new entry.
  const byId = new Map(all.map((d) => [d.id, d]));
  const replaces = new Map(all.map((d) => [d.id, d.replaces ?? null]));
  const keptDays = [...new Set(input.places.map((p) => p.day))].sort();
  const last = keptDays.at(-1);
  const changes: Cell[][] = [];
  if (last) {
    const now = input.places.filter((p) => p.day === last && shownIds.has(p.document_id));
    const starts = new Set<string>();
    for (const w of CHANGE_WINDOWS) {
      const from: string | undefined = keptDays.find((k) => k >= dayMinus(last, w));
      // A window that starts on the same day as a shorter one says nothing new, so each move is listed once.
      if (!from || from === last || starts.has(from)) continue;
      starts.add(from);
      const key = (p: PlaceRow) => `${p.league}|${firstVersion(p.document_id, replaces)}`;
      const then = new Map(input.places.filter((p) => p.day === from).map((p) => [key(p), p]));
      for (const p of now) {
        const was = then.get(key(p));
        if (!was || (was.place === p.place && Number(was.score) === Number(p.score))) continue;
        const d = byId.get(p.document_id)!;
        // A method change only when both days say which instructions made the score: a day kept before that was
        // recorded (24 Dec 2026) says nothing either way.
        const why =
          was.document_id !== p.document_id
            ? C.why.version
            : was.version && p.version && was.version !== p.version
              ? C.why.method
              : Number(was.score) !== Number(p.score)
                ? C.why.score
                : C.why.others;
        changes.push([d.slug, d.company, kindOrTitle(d), tableName(p.league), C.window(w), from, was.place, p.place, Number(was.score), Number(p.score), why]);
      }
    }
  }
  // The week first, then the biggest moves in place, then in score, so the stories lead.
  const placeMove = (r: Cell[]) => Math.abs(Number(r[6]) - Number(r[7]));
  const scoreMove = (r: Cell[]) => Math.abs(Number(r[8]) - Number(r[9]));
  const windowDays = (r: Cell[]) => parseInt(String(r[4]), 10);
  changes.sort((a, b) => windowDays(a) - windowDays(b) || placeMove(b) - placeMove(a) || scoreMove(b) - scoreMove(a) || String(a[1]).localeCompare(String(b[1]), "en-GB"));
  // On the page, only the moves worth a post: every new version, method or score change, and others moving 3 or more.
  const worthShowing = changes.filter((r) => r[10] !== C.why.others || placeMove(r) >= BIG_MOVE);

  const coming = upcoming.filter((d) => shownIds.has(d.id)).map((d) => {
    const left = daysBetween(utc, d.effective_on!);
    return [d.slug, d.company, kindOrTitle(d), d.effective_on!, left, yesNo(left <= SOON_DAYS), link(d.slug)];
  });

  const refused = shownTo(input.notRead, false)
    .filter((d) => !!d.site_refused)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((d) => {
      const reason = d.refusal_reason ? (NOT_READ.reasons as Record<NotReadReason, string>)[d.refusal_reason as NotReadReason] ?? null : null;
      const added = day(d.created_at);
      return [
        d.slug,
        d.company ?? siteOf(d.url),
        kindWords(d.doc_type as DocType),
        siteOf(d.url),
        reason,
        d.lookups ?? 0,
        added,
        yesNo(!!added && daysBetween(added, input.today) < NEW_DAYS),
        d.url,
      ];
    });

  const c = C.cols;
  return [
    {
      key: "documents",
      ...C.tables.documents,
      cols: [c.id, c.company, c.document, c.audience, c.kind, c.industry, c.country, c.score, c.clarity, c.answered, c.status, c.place, c.of, c.median, c.inForce, c.readOn, c.checked, c.views1, c.views7, c.views28, c.page, c.source],
      rows: documents,
      show: [1, 2, 3, 5, 7, 10, [11, 12], 18],
    },
    {
      key: "points",
      ...C.tables.points,
      cols: [c.id, c.company, c.document, c.point, c.pointName, c.answer, c.marks, c.quote, c.section, c.moreQuotes],
      rows: points,
      show: null,
    },
    {
      key: "changes",
      ...C.tables.changes,
      cols: [c.id, c.company, c.document, c.table, c.window, c.since, c.oldPlace, c.newPlace, c.oldScore, c.newScore, c.why],
      rows: changes,
      show: [1, 2, 3, 4, 6, 7, 8, 9, 10],
      pageRows: worthShowing,
    },
    { key: "upcoming", ...C.tables.upcoming, cols: [c.id, c.company, c.document, c.inForce, c.daysToGo, c.soon, c.page], rows: coming, show: [1, 2, 3, 4, 5] },
    {
      key: "notRead",
      ...C.tables.notRead,
      cols: [c.id, c.company, c.document, c.site, c.reason, c.lookedUp, c.added, c.newThisWeek, c.source],
      rows: refused,
      show: [1, 2, 3, 4, 5, 6, 7],
    },
  ];
}

// A CSV file any spreadsheet opens: a byte order mark so Excel reads UTF-8, every field quoted when it must be, and
// a cell that starts like a formula made plain, so a company's name can never run as a formula.
export function toCsv(t: Pick<Table, "cols" | "rows">) {
  const cell = (v: Cell) => {
    if (v === null || v === undefined) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + [t.cols, ...t.rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export const CSV_NAME: Record<TableKey, string> = {
  documents: "documents",
  points: "eight-points",
  changes: "changes",
  upcoming: "coming-up",
  notRead: "pages-we-cant-read",
};
export const tableFromFile = (file: string): TableKey | null =>
  (Object.entries(CSV_NAME).find(([, name]) => `${name}.csv` === file)?.[0] as TableKey | undefined) ?? null;

// The columns read, all open to the public key (lib/columns.ts): the public tables' own, plus the check date and the
// quotes the page shows. The quotes a check dropped live in another table and never come here.
export const CONTENT_COLUMNS =
  "id, slug, url, replaces, company, title, doc_type, industry, service_kind, read_at, effective_on, parent, applies_to, clarity_measures, prompt_version, kind, checked_at, points(n, label, quotes)";

// Every row of a query, a page at a time: the database hands back at most 1,000 at once.
async function everyRow<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; from < 100_000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(`Content failed: ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function loadContent(now = new Date()): Promise<Table[]> {
  const db = serverClient();
  const today = singaporeDay(now.toISOString());
  const since = dayMinus(today, 27);
  const [docs, views, notRead, lastRes, disputedRes] = await Promise.all([
    everyRow<ContentDoc>((a, b) =>
      publicClient().from("documents").select(CONTENT_COLUMNS).eq("status", "done").eq("awaiting_check", false).order("id").range(a, b) as unknown as PromiseLike<{
        data: ContentDoc[] | null;
        error: { message: string } | null;
      }>,
    ),
    everyRow<ViewRow>((a, b) => db.from("document_views").select("document_id, day, views").gte("day", since).order("day").order("document_id").range(a, b)),
    loadNotRead(db, { lookups: true }),
    db.from("league_places").select("day").eq("seen_by", "public").order("day", { ascending: false }).limit(1),
    db.from("documents").select("id").eq("dispute_hold", true),
  ]);
  if (disputedRes.error) throw new Error(`Content failed: ${disputedRes.error.message}`);
  if (lastRes.error) throw new Error(`Content failed: ${lastRes.error.message}`);
  // The last day kept, and the first day kept in each window before it (as lib/numbers.ts finds them): only those days
  // are read. One row per document per day, so a list of days is asked for one day at a time.
  const last = lastRes.data?.[0]?.day as string | undefined;
  const firsts = last
    ? await Promise.all(
        CHANGE_WINDOWS.map(async (w) => {
          const { data, error } = await db.from("league_places").select("day").eq("seen_by", "public").gte("day", dayMinus(last, w)).order("day").limit(1);
          if (error) throw new Error(`Content failed: ${error.message}`);
          return data?.[0]?.day as string | undefined;
        }),
      )
    : [];
  const days = last ? [...new Set([last, ...firsts.filter((d): d is string => !!d)])] : [];
  const places = days.length
    ? await everyRow<PlaceRow>((a, b) =>
        db.from("league_places").select("day, document_id, league, place, score, version").eq("seen_by", "public").in("day", days).order("day").order("document_id").range(a, b),
      )
    : [];
  const disputed = new Set((disputedRes.data ?? []).map((r) => r.id as string));
  return contentTables({ docs, views, places, notRead, today, utcToday: todayUtc(), base: siteUrl(), disputed });
}

// The top of the page: what to post about today, in one line. Worked out from the tables, so it never disagrees.
export type Summary = { soon: number; newDenied: number; moved: number; top: string | null };
export function contentSummary(tables: Table[]): Summary {
  const t = (k: TableKey) => tables.find((x) => x.key === k)!;
  const docs = t("documents");
  const views7 = docs.cols.indexOf(C.cols.views7);
  const first = docs.rows[0];
  const ch = t("changes");
  return {
    soon: t("upcoming").rows.filter((r) => r[t("upcoming").cols.indexOf(C.cols.soon)] === C.yes).length,
    newDenied: t("notRead").rows.filter((r) => r[t("notRead").cols.indexOf(C.cols.newThisWeek)] === C.yes).length,
    moved: ch.rows.filter((r) => r[4] === C.window(CHANGE_WINDOWS[0]) && Math.abs(Number(r[6]) - Number(r[7])) >= BIG_MOVE).length,
    top: first && Number(first[views7]) > 0 ? `${first[1]} ${first[2]}` : null,
  };
}
