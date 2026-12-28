import { medianScore } from "./rounding";
import { clarity, isMeasures } from "./clarity";
import { replacedIds } from "./replaces";
import { isMain, score, VALUE, type DocType, type Label } from "./questions";

export { isMain };
import { isUpcoming } from "./dates";
import { seesAdult, showable } from "./industries";
import { getViewer, publicClient, visitorClient } from "./supabase/server";

// Leagues (brief 4, approved by the PO on 13 Dec 2026): who the service is for, crossed with the kind of document.
// Each league has its own places and its own median. Places always mean the score place.
export type Audience = "consumer" | "business";
export type LeagueKey = `${Audience}-${DocType}`;
export const AUDIENCES: Audience[] = ["consumer", "business"];
export const KINDS: DocType[] = ["terms", "privacy"];
export const DEFAULT_AUDIENCE: Audience = "consumer";
export const DEFAULT_KIND: DocType = "terms";
export const PAGE = 20; // rows shown at first, and added by each "show more"
export const MIN_FOR_MEDIAN = 5; // a median of fewer documents says nothing
// Industries are grouped by their trimmed name, with no name read as "Other": the home page's industry tables and a
// document page's industry median use the same groups.
export const industryOf = (d: { industry?: string | null }) => (d.industry ?? "").trim() || "Other";

export type Scored = {
  id: string;
  company: string;
  title: string | null;
  doc_type: DocType;
  service_kind: string | null;
  kind?: string | null; // main, add_on, extra_agreement, rules or website_only; none before kinds were found
  score: { value: number; ranked: boolean };
  clarity?: number | null; // measured in code; none until measured (lib/clarity.ts)
};

// A document with no audience recorded reads as a consumer document, as its page already says.
export const audienceOf = (d: { service_kind: string | null }): Audience => (d.service_kind === "business" ? "business" : "consumer");
export const leagueOf = (d: Pick<Scored, "service_kind" | "doc_type">): LeagueKey => `${audienceOf(d)}-${d.doc_type}`;

export type Placed<T> = T & { rank: number; shared: boolean };

// Highest score first. Equal scores share a place; within it the clearer document comes first, then by name (the PO,
// 19 Dec 2026). A document not yet measured for clarity comes last in its place.
export function placeAll<T extends Scored>(docs: T[]): Placed<T>[] {
  const ranked = docs
    .filter((d) => d.score.ranked)
    .sort((a, b) => b.score.value - a.score.value || byClarity(a, b) || byName(a, b));
  // One pass over the sorted list: a place is the position of the first row with that score.
  const count = new Map<number, number>();
  for (const d of ranked) count.set(d.score.value, (count.get(d.score.value) ?? 0) + 1);
  let rank = 0;
  return ranked.map((d, i) => {
    if (i === 0 || ranked[i - 1].score.value !== d.score.value) rank = i + 1;
    return { ...d, rank, shared: (count.get(d.score.value) ?? 0) > 1 };
  });
}

export const byClarity = (a: Scored, b: Scored) => (b.clarity ?? -1) - (a.clarity ?? -1);

export const byName = (a: Scored, b: Scored) =>
  a.company.localeCompare(b.company, "en-GB") || (a.title ?? "").localeCompare(b.title ?? "", "en-GB") || a.id.localeCompare(b.id);

// Rounded to one decimal in whole tenths, so an exact half always rounds up (lib/rounding.ts).
export const medianOf = medianScore;

// Medians, group figures and the parent table count main documents only (28 Dec 2026), so a company's add-ons never pull
// its own figures down or count it twice.
export function medianFrom(rows: { kind?: string | null; score: { value: number } }[]) {
  const main = rows.filter(isMain);
  return main.length >= MIN_FOR_MEDIAN ? medianOf(main.map((d) => d.score.value)) : null;
}

export type League<T extends Scored> = { key: LeagueKey; rows: Placed<T>[]; median: number | null };

// Every document lands in exactly one league.
export function splitLeagues<T extends Scored>(docs: T[]): Record<LeagueKey, League<T>> {
  const out = {} as Record<LeagueKey, League<T>>;
  for (const a of AUDIENCES)
    for (const k of KINDS) {
      const key: LeagueKey = `${a}-${k}`;
      const rows = placeAll(docs.filter((d) => leagueOf(d) === key));
      out[key] = { key, rows, median: medianFrom(rows) };
    }
  return out;
}

// "clear" lists the clearest first. Places stay the score places.
export type Order = "desc" | "asc" | "clear";
export type View = { audience: Audience; kind: DocType; order: Order; show: number };

// Reads the switches, the sort and "show more" from the address. Anything unknown falls back to the default.
export function readView(params: Record<string, string | string[] | undefined>): View {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const audience = (AUDIENCES as string[]).includes(one("for")) ? (one("for") as Audience) : DEFAULT_AUDIENCE;
  const kind = (KINDS as string[]).includes(one("kind")) ? (one("kind") as DocType) : DEFAULT_KIND;
  const order: Order = one("order") === "asc" ? "asc" : one("order") === "clear" ? "clear" : "desc";
  const asked = /^\d{1,5}$/.test(one("show")) ? Number(one("show")) : PAGE;
  const show = Math.max(PAGE, Math.ceil(asked / PAGE) * PAGE);
  return { audience, kind, order, show };
}

// The industry section's own switches, apart from the table's (the PO, 23 Dec 2026): "ifor" and "ikind".
export type IndustryView = { audience: Audience; kind: DocType };
export function readIndustryView(params: Record<string, string | string[] | undefined>): IndustryView {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const audience = (AUDIENCES as string[]).includes(one("ifor")) ? (one("ifor") as Audience) : DEFAULT_AUDIENCE;
  const kind = (KINDS as string[]).includes(one("ikind")) ? (one("ikind") as DocType) : DEFAULT_KIND;
  return { audience, kind };
}

// The rows a view shows: lowest first, or clearest first, with places unchanged; then cut to "show".
export function visibleRows<T extends Scored>(league: League<T>, view: Pick<View, "order" | "show">) {
  // Lowest first still lists a shared place clearest first.
  const ordered =
    view.order === "asc"
      ? [...league.rows].sort((a, b) => a.score.value - b.score.value || byClarity(a, b) || byName(a, b))
      : view.order === "clear"
        ? [...league.rows].sort((a, b) => byClarity(a, b) || b.score.value - a.score.value || byName(a, b))
        : league.rows;
  const rows = ordered.slice(0, view.show);
  return { rows, more: ordered.length > rows.length };
}

// What the tables read, all of it open to the public key (lib/columns.ts).
export const LEAGUE_COLUMNS = "id, slug, url, replaces, company, title, doc_type, industry, service_kind, read_at, effective_on, parent, applies_to, clarity_measures, prompt_version, kind, points(n, label)";

// The documents the tables are made from, as the given client may see them.
export const queryLeague = (supabase: Pick<ReturnType<typeof publicClient>, "from">) =>
  supabase.from("documents").select(LEAGUE_COLUMNS).eq("status", "done").eq("awaiting_check", false).order("read_at", { ascending: false });

export type LeagueRow = NonNullable<Awaited<ReturnType<typeof queryLeague>>["data"]>[number];

export async function loadLeague() {
  const supabase = await visitorClient();
  // The documents and who is asking, both at once.
  const [viewer, { data }] = await Promise.all([getViewer(), queryLeague(supabase)]);
  return leagueFrom(data ?? [], seesAdult(viewer));
}

// The tables from the documents. "adult" says whether Gambling and Adult may be shown.
export function leagueFrom(data: LeagueRow[], adult: boolean) {
  // The public guard runs first, so a hidden document never takes a place or moves a median.
  const all = showable(data, adult).map((d) => ({
    ...d,
    doc_type: d.doc_type as DocType,
    score: score(d.doc_type as DocType, d.points as { n: number; label: Label }[], VALUE, isMain(d)),
    clarity: isMeasures(d.clarity_measures) ? clarity(d.clarity_measures).score : null,
  }));
  // A document not yet in force has its own section, and takes no place in a table until its date.
  // One replaced by a newer version in force has no place either.
  const replaced = replacedIds(all);
  const docs = all.filter((d) => !isUpcoming(d) && !replaced.has(d.id));
  const upcoming = all.filter((d) => isUpcoming(d)).sort((a, b) => a.effective_on!.localeCompare(b.effective_on!) || byName(a, b));
  return { all, docs, upcoming, leagues: splitLeagues(docs) };
}

export const kindWords = (t: DocType) => (t === "privacy" ? "Privacy policy" : "Terms of service");

// What a list calls a document: its kind for a main one, and its own title for any other, so extra terms never pass
// for a company's main terms (28 Dec 2026).
// An extra document's own title, without the company's name when the title starts with it (the reviewer, 29 Dec 2026):
// "Meta AI" over "Meta AI's Terms of Service" reads "Terms of Service". The name sits right above it in every list.
export const kindOrTitle = (d: { kind?: string | null; title: string | null; doc_type: DocType; company?: string | null }) =>
  isMain(d) ? kindWords(d.doc_type) : withoutCompany(d.title?.trim() || "", d.company) || kindWords(d.doc_type);

export function withoutCompany(title: string, company: string | null | undefined) {
  const name = company?.trim();
  if (!name || title.slice(0, name.length).toLowerCase() !== name.toLowerCase()) return title;
  // Only a whole name: "Meta AI's Terms" or "Meta AI Terms", never "Metaverse Terms" under "Meta".
  const rest = title.slice(name.length).match(/^(?:['\u2019]s)?\s+(\S.*)$/)?.[1];
  // Not when the rest is another name's: "Meta AI's Terms" under "Meta" stays whole, never "AI's Terms".
  if (!rest || /^\S+['\u2019]s\b/.test(rest)) return title;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

// The number a list shows: none for a document that is not main and not ranked (28 Dec 2026). Its silent points would
// make a low number that says nothing about the company's deal.
export const shownScore = (d: { kind?: string | null; score: { value: number; ranked: boolean } }) =>
  isMain(d) || d.score.ranked ? d.score.value.toFixed(1) : null;

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"],
    v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
