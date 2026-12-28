import { ADMIN_NUMBERS } from "./copy";
import { groupStats, type GroupRow, type GroupStat } from "./group-stats";
import { isSignedInOnly } from "./industries";
import { isMain, leagueFrom, queryLeague, type LeagueKey } from "./league";
import type { SeenBy } from "./places";
import { costOf } from "./readers";
import { flagsOf } from "./region-address";
import { publicClient, serverClient } from "./supabase/server";
import { firstDay, topViewed } from "./trending";

// The numbers page (the PO, 23 Dec 2026): admins only, read only. What moved, what people read, and how many joined,
// Gambling and Adult included, so the team can see the site at a glance and pick what to post.
// Only counts leave this file: never an email address or anything else about a member.

const HOUR = 3_600_000;
export const NUMBERS_SHOWN = 10;
export const MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];

export type Window = { day: number; week: number; all: number };

// How many of the times fall in the last 24 hours, the last 7 days, and ever. A time in the future counts as now.
export function windows(times: (string | null | undefined)[], now: Date): Window {
  const out = { day: 0, week: 0, all: 0 };
  for (const t of times) {
    if (!t) continue;
    const age = now.getTime() - Date.parse(t);
    if (Number.isNaN(age)) continue;
    out.all++;
    if (age < 7 * 24 * HOUR) out.week++;
    if (age < 24 * HOUR) out.day++;
  }
  return out;
}

// The day a time falls on in Singapore, as the view counts and the places store days.
export const singaporeDay = (t: string) => new Date(Date.parse(t) + 8 * HOUR).toISOString().slice(0, 10);

// The day with the most, and how many. Equal days: the earlier one, the first to reach it.
export function busiest(times: (string | null | undefined)[]): { day: string; count: number } | null {
  const per = new Map<string, number>();
  for (const t of times) if (t && !Number.isNaN(Date.parse(t))) per.set(singaporeDay(t), (per.get(singaporeDay(t)) ?? 0) + 1);
  let best: { day: string; count: number } | null = null;
  for (const [day, count] of per) if (!best || count > best.count || (count === best.count && day < best.day)) best = { day, count };
  return best;
}

// What readings cost at list price (the PO and the CFO, 25 Dec 2026): today and this month, in Singapore days, from
// the tokens each reading used. A live reading has no model of its own in the log, so it is priced as the live model.
export type Spend = { readings: number; usd: number };
export type TokenRow = { at: string; model?: string | null; input: number; output: number; cacheWrite?: number | null; cacheRead?: number | null };

export function spend(rows: TokenRow[], now: Date): { today: Spend; month: Spend } {
  const day = singaporeDay(now.toISOString());
  const month = day.slice(0, 7);
  const out = { today: { readings: 0, usd: 0 }, month: { readings: 0, usd: 0 } };
  for (const r of rows) {
    if (!r.at || Number.isNaN(Date.parse(r.at))) continue;
    const on = singaporeDay(r.at);
    if (on.slice(0, 7) !== month) continue;
    const usd = costOf(r.model ?? null, r.input ?? 0, r.output ?? 0, r.cacheWrite ?? 0, r.cacheRead ?? 0) ?? 0;
    out.month.readings++;
    out.month.usd += usd;
    if (on === day) {
      out.today.readings++;
      out.today.usd += usd;
    }
  }
  return out;
}

// The first moment of this month in Singapore.
export const monthStart = (now: Date) => new Date(`${singaporeDay(now.toISOString()).slice(0, 7)}-01T00:00:00+08:00`).toISOString();

export const nextMilestone = (n: number) => MILESTONES.find((m) => m > n) ?? null;

// The first version of a document: a newer version names the one it replaces, so a move follows a document through
// its versions. A loop in the chain stops where it started.
export function firstVersion(id: string, replaces: Map<string, string | null>) {
  const seen = new Set<string>();
  let at = id;
  while (!seen.has(at)) {
    seen.add(at);
    const older = replaces.get(at);
    if (!older) break;
    at = older;
  }
  return at;
}

export type PlaceAt = { seen_by: SeenBy; document_id: string; league: LeagueKey; place: number; shared: boolean };
export type Move = { seen_by: SeenBy; document_id: string; league: LeagueKey; then: PlaceAt; now: PlaceAt; up: number };

// Each document's place then and now, in the same set and table. "up" is how many places it climbed, so a fall is
// negative. The largest moves first, then the higher place now, then by id, so the order is stable.
export function moves(then: PlaceAt[], now: PlaceAt[], replaces: Map<string, string | null>): Move[] {
  const key = (p: PlaceAt) => `${p.seen_by}|${p.league}|${firstVersion(p.document_id, replaces)}`;
  const before = new Map(then.map((p) => [key(p), p]));
  const out: Move[] = [];
  for (const p of now) {
    const was = before.get(key(p));
    if (!was || was.place === p.place) continue;
    out.push({ seen_by: p.seen_by, document_id: p.document_id, league: p.league, then: was, now: p, up: was.place - p.place });
  }
  return out.sort((a, b) => Math.abs(b.up) - Math.abs(a.up) || a.now.place - b.now.place || a.document_id.localeCompare(b.document_id));
}

type Doc = {
  id: string;
  slug: string;
  company: string;
  title: string | null;
  doc_type: string;
  industry: string | null;
  applies_to: string | null;
  replaces: string | null;
  read_at: string | null;
  created_at: string;
  status: string;
  kind?: string | null;
};

export type Named = { id: string; slug: string; company: string; title: string | null; doc_type: string; industry: string | null };

export type Numbers = {
  read: Window;
  readAdult: Window;
  runs: Window;
  members: Window;
  over18: Window;
  views: { today: number; week: number };
  ranked: { public: number; all: number };
  busiest: { day: string; count: number } | null;
  nextRead: number | null;
  nextMembers: number | null;
  placesOn: { then: string; now: string } | null;
  moves: Record<SeenBy, Move[]>;
  viewed: (Named & { views: number })[];
  fresh: (Named & { created_at: string })[];
  docs: Map<string, Named>;
  groups: Groups | null;
  spend: { live: { today: Spend; month: Spend }; trials: { today: Spend; month: Spend } };
};

export type Groups = { then: string | null; now: string; tables: GroupStat[]; countries: GroupStat[]; industries: GroupStat[] };

// A document's countries: each place its region names, or none named. Names we know are spelt one way.
export const NO_COUNTRY = ADMIN_NUMBERS.noCountry;
export function countriesOf(appliesTo: string | null | undefined): string[] {
  const parts = (appliesTo ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return [NO_COUNTRY];
  const known = flagsOf(appliesTo).map((f) => f.name);
  return [...new Set(known.length === parts.length ? known : parts)];
}

export const ALL_TABLES = ADMIN_NUMBERS.allTables;

// Scores by table, country and industry on the last day kept, as everyone sees the tables, and their move since the
// day compared with: a week before, or the first day kept after it. Only days that say which instructions made each
// score are used, so a change of method is never shown as documents moving.
async function loadGroups(docs: Map<string, Doc>, leagueName: (k: LeagueKey) => string): Promise<Groups | null> {
  const db = serverClient();
  const { data: last } = await db.from("league_places").select("day").not("version", "is", null).order("day", { ascending: false }).limit(1);
  const now = last?.[0]?.day as string | undefined;
  if (!now) return null;
  const weekBefore = new Date(Date.parse(`${now}T00:00:00Z`) - 7 * 24 * HOUR).toISOString().slice(0, 10);
  const { data: first } = await db
    .from("league_places")
    .select("day")
    .not("version", "is", null)
    .gte("day", weekBefore)
    .order("day")
    .limit(1);
  const then = (first?.[0]?.day as string | undefined) ?? null;
  const days = then && then < now ? [then, now] : [now];
  const { data, error } = await db
    .from("league_places")
    .select("day, document_id, league, score, version")
    .eq("seen_by", "public")
    .in("day", days);
  if (error) throw new Error(`Numbers failed: ${error.message}`);
  type Kept = { day: string; document_id: string; league: LeagueKey; score: number | string; version: string | null };
  const rows = ((data ?? []) as Kept[]).map((r) => ({ ...r, score: Number(r.score), doc_type: r.league.endsWith("privacy") ? "privacy" : "terms" }));
  // Main documents only, as on the public tables (28 Dec 2026).
  const on = (day: string): GroupRow[] => rows.filter((r) => r.day === day && isMain(docs.get(r.document_id) ?? {}));
  const before = days.length === 2 ? on(days[0]) : null;
  const league = new Map(rows.map((r) => [r.document_id, r.league]));
  const doc = (id: string) => docs.get(id);
  return {
    then: days.length === 2 ? days[0] : null,
    now,
    tables: groupStats(on(now), before, (id) => [ALL_TABLES, ...(league.has(id) ? [leagueName(league.get(id)!)] : [])]),
    countries: groupStats(on(now), before, (id) => countriesOf(doc(id)?.applies_to)),
    industries: groupStats(on(now), before, (id) => [(doc(id)?.industry ?? "").trim() || ADMIN_NUMBERS.otherIndustry]),
  };
}

// Every member, counted a page at a time. Only when each joined is kept; a member counts once their email is confirmed.
async function memberTimes() {
  const db = serverClient();
  const times: string[] = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Members failed: ${error.message}`);
    for (const u of data.users) if (u.email_confirmed_at) times.push(u.created_at);
    if (data.users.length < 1000) break;
  }
  return times;
}

// The day places were last kept, and the day to compare with: a week before it, or the first day kept if that is later.
async function placeDays(): Promise<{ then: string; now: string } | null> {
  const db = serverClient();
  const { data: last } = await db.from("league_places").select("day").order("day", { ascending: false }).limit(1);
  const now = last?.[0]?.day as string | undefined;
  if (!now) return null;
  const weekBefore = new Date(Date.parse(`${now}T00:00:00Z`) - 7 * 24 * HOUR).toISOString().slice(0, 10);
  const { data: first } = await db.from("league_places").select("day").gte("day", weekBefore).order("day").limit(1);
  const then = first?.[0]?.day as string | undefined;
  return then && then < now ? { then, now } : null;
}

export async function loadNumbers(now = new Date(), leagueName: (k: LeagueKey) => string = (k) => k): Promise<Numbers> {
  const db = serverClient();
  const weekAgo = new Date(now.getTime() - 7 * 24 * HOUR).toISOString();
  const [docsRes, runsRes, over18Res, viewsRes, members, days, signedOut, trialsRes] = await Promise.all([
    db.from("documents").select("id, slug, company, title, doc_type, industry, applies_to, replaces, read_at, created_at, status, kind"),
    db.from("reading_log").select("at, why, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens"),
    db.from("over_18").select("ticked_at"),
    db.from("document_views").select("document_id, day, views").gte("day", firstDay(now)),
    memberTimes(),
    placeDays(),
    queryLeague(publicClient()),
    db.from("reader_trials").select("created_at, model, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens").gte("created_at", monthStart(now)),
  ]);
  const failed = docsRes.error ?? runsRes.error ?? over18Res.error ?? viewsRes.error ?? signedOut.error ?? trialsRes.error;
  if (failed) throw new Error(`Numbers failed: ${failed.message}`);

  const docs = (docsRes.data ?? []) as Doc[];
  const done = docs.filter((d) => d.status === "done");
  const byId = new Map<string, Named>(docs.map((d) => [d.id, d]));
  const replaces = new Map(docs.map((d) => [d.id, d.replaces]));

  // Ranked now, both ways: as everyone sees the tables, and with Gambling and Adult.
  const everyone = await queryLeague(db);
  if (everyone.error) throw new Error(`Numbers failed: ${everyone.error.message}`);
  const count = (data: Parameters<typeof leagueFrom>[0], adult: boolean) =>
    Object.values(leagueFrom(data, adult).leagues).reduce((n, l) => n + l.rows.length, 0);

  // The two days of places, both sets.
  const placed: Record<SeenBy, Move[]> = { public: [], all: [] };
  if (days) {
    const { data, error } = await db
      .from("league_places")
      .select("day, seen_by, document_id, league, place, shared")
      .in("day", [days.then, days.now]);
    if (error) throw new Error(`Numbers failed: ${error.message}`);
    const rows = (data ?? []) as (PlaceAt & { day: string })[];
    const all = moves(rows.filter((r) => r.day === days.then), rows.filter((r) => r.day === days.now), replaces);
    placed.public = all.filter((m) => m.seen_by === "public").slice(0, NUMBERS_SHOWN);
    placed.all = all.filter((m) => m.seen_by === "all").slice(0, NUMBERS_SHOWN);
  }

  const views = viewsRes.data ?? [];
  const today = firstDay(now, 1);
  const read = windows(done.map((d) => d.read_at), now);
  const memberCount = windows(members, now);
  return {
    read,
    readAdult: windows(done.filter((d) => isSignedInOnly(d.industry)).map((d) => d.read_at), now),
    // Readings only: a facts call is a cost, not a reading (28 Dec 2026). Its cost stays in the spend below.
    runs: windows((runsRes.data ?? []).filter((r) => r.why !== "facts").map((r) => r.at), now),
    members: memberCount,
    over18: windows((over18Res.data ?? []).map((r) => r.ticked_at), now),
    views: {
      today: views.filter((v) => v.day === today).reduce((n, v) => n + v.views, 0),
      week: views.reduce((n, v) => n + v.views, 0),
    },
    ranked: { public: count(signedOut.data ?? [], false), all: count(everyone.data ?? [], true) },
    busiest: busiest(done.map((d) => d.read_at)),
    nextRead: nextMilestone(read.all),
    nextMembers: nextMilestone(memberCount.all),
    placesOn: days,
    moves: placed,
    viewed: topViewed(views, 1)
      .slice(0, NUMBERS_SHOWN)
      .flatMap((v) => (byId.has(v.id) ? [{ ...byId.get(v.id)!, views: v.views }] : [])),
    // Documents added in the last 7 days and read, newest first. A new version of a known document is not new, and
    // reading an older one again does not make it new.
    fresh: done.filter((d) => !d.replaces && d.created_at >= weekAgo).sort((a, b) => b.created_at.localeCompare(a.created_at)),
    docs: byId,
    groups: await loadGroups(new Map(docs.map((d) => [d.id, d])), leagueName),
    spend: {
      live: spend(
        (runsRes.data ?? []).map((r) => ({ at: r.at, input: r.input_tokens, output: r.output_tokens, cacheWrite: r.cache_write_tokens, cacheRead: r.cache_read_tokens })),
        now,
      ),
      trials: spend(
        (trialsRes.data ?? []).map((r) => ({
          at: r.created_at,
          model: r.model,
          input: r.input_tokens ?? 0,
          output: r.output_tokens ?? 0,
          cacheWrite: r.cache_write_tokens,
          cacheRead: r.cache_read_tokens,
        })),
        now,
      ),
    },
  };
}
