import type { SupabaseClient } from "@supabase/supabase-js";
import { checkedUrl, pageStatus, robotsRule, TDM_REFUSAL, tdmRule } from "./fetch-doc";
import { showable } from "./industries";
import type { DocType } from "./questions";
import { siteOf } from "./sites";

// Sites that block our reader, shown in public with the block in the site's own words (the PO, 22 Dec 2026): a rule in
// its robots file or its text and data mining file, or its server turning our reader away. A server's answer can be a
// passing fault, so it is listed only when it holds a day or more after the first one.
export const SERVER_CODES = [401, 403, 429, 451] as const;
export type NotReadReason = "robots_all" | "robots_ours" | "tdm" | `server_${(typeof SERVER_CODES)[number]}`;
export type NotReadRule = { reason: NotReadReason; rule: string; others: number | null };

const STATUS_WORDS: Record<number, string> = { 401: "Unauthorized", 403: "Forbidden", 429: "Too Many Requests", 451: "Unavailable For Legal Reasons" };

// The error a reading leaves when a site's server turned our reader away (lib/fetch-doc.ts).
export const SERVER_REFUSAL = "The site refused our reader.";
const DAY = 86_400_000;
// A server's refusal is asked again only once a day has passed since the first.
export const serverDue = (firstAt: string | null, now = Date.now()) => !!firstAt && now - Date.parse(firstAt) >= DAY;

// Checks the site's rules again, now, and its server's answer when `server` says so. Null when nothing blocks us.
export async function checkRefusal(raw: string, opts: { server?: boolean } = {}): Promise<NotReadRule | null> {
  let url: URL;
  try {
    url = await checkedUrl(raw);
  } catch {
    return null;
  }
  const robots = await robotsRule(url);
  if (!robots.allowed && robots.for && robots.line) {
    return { reason: robots.for === "ours" ? "robots_ours" : "robots_all", rule: robots.line, others: robots.others ?? null };
  }
  const tdm = await tdmRule(url);
  if (tdm) return { reason: "tdm", rule: tdm, others: null };
  if (!opts.server) return null;
  try {
    const status = await pageStatus(url);
    if ((SERVER_CODES as readonly number[]).includes(status)) {
      return { reason: `server_${status}` as NotReadReason, rule: `Server answer: ${status} ${STATUS_WORDS[status]}`, others: null };
    }
  } catch {}
  return null;
}

// Checked again when the last check is older than this.
export const RECHECK_DAYS = 7;
export const isStale = (checkedAt: string | null, now = Date.now()) => !checkedAt || now - Date.parse(checkedAt) > RECHECK_DAYS * DAY;

type Candidate = { url: string; status: string; site_refused: boolean | null };
// Any link a reading was refused on, on a company's own site, never a shared host. A page someone has since pasted and
// we read leaves the list, as its reading is no longer a failure.
export const mayList = (d: Candidate) => d.status === "failed" && !!d.site_refused && !!siteOf(d.url);

// A site that reserves its text from machine reading is listed with no invitation to paste it, anywhere (the PO,
// 23 Dec 2026). Robots files and servers shut out our reader, not people, so those pages may still be pasted.
export const reservesText = (d: { error?: string | null; refusal_reason?: string | null }) => d.refusal_reason === "tdm" || d.error === TDM_REFUSAL;

export const NOT_READ_COLUMNS =
  "id, slug, url, company, doc_type, status, error, created_at, industry, site_refused, refusal_reason, refusal_rule, refusal_others, refusal_checked_at";
export type NotReadDoc = {
  id: string;
  slug: string;
  url: string;
  company?: string | null;
  doc_type: DocType;
  status: string;
  error: string | null;
  created_at: string;
  industry: string | null;
  site_refused: boolean | null;
  refusal_reason: string | null;
  refusal_rule: string | null;
  refusal_others: number | null;
  refusal_checked_at: string | null;
  lookups?: number;
};

// Checks an entry again if its check is old, saves what it found, and returns the entry as it now stands. A server's
// refusal is asked again only a day after the first.
export async function recheck(db: SupabaseClient, d: NotReadDoc, now = Date.now()): Promise<NotReadDoc> {
  if (!isStale(d.refusal_checked_at, now)) return d;
  const byServer = d.error === SERVER_REFUSAL;
  if (byServer && !serverDue(d.created_at, now)) return d;
  const found = await checkRefusal(d.url, { server: byServer });
  const change = { refusal_reason: found?.reason ?? null, refusal_rule: found?.rule ?? null, refusal_others: found?.others ?? null, refusal_checked_at: new Date(now).toISOString() };
  await db.from("documents").update(change).eq("id", d.id);
  return { ...d, ...change };
}

// What a visitor may see listed: refused, still blocked when last checked, and in an industry they may see. An admin
// tags a betting or adult site's entry with its industry, and then only those who ticked 18 or over see it.
// A site's home page is no document: it was added to find the terms it links to, and the site stopped us first. It is
// never listed, nor offered for pasting (the PO, 23 Dec 2026).
export const isHomePage = (url: string) => {
  try {
    const u = new URL(url);
    return (u.pathname === "/" || u.pathname === "") && !u.search;
  } catch {
    return false;
  }
};

// Most looked up first, as the leaderboard puts its highest first (the PO, 23 Dec 2026); then by site name.
export const shownTo = (docs: NotReadDoc[], adult: boolean) =>
  showable(docs.filter((d) => mayList(d) && !isHomePage(d.url) && !!d.refusal_reason && !!d.refusal_checked_at), adult).sort(
    (a, b) => (b.lookups ?? 0) - (a.lookups ?? 0) || String(siteOf(a.url)).localeCompare(String(siteOf(b.url)), "en-GB") || a.id.localeCompare(b.id),
  );

// The home page's short list: only entries checked in the last week, so the page never waits on another site. The
// nightly job checks the older ones again.
export const HOME_NOT_READ = 6;
export function forHome(docs: NotReadDoc[], adult: boolean, now = Date.now()) {
  const all = shownTo(docs, adult);
  return { rows: all.filter((d) => !isStale(d.refusal_checked_at, now)).slice(0, HOME_NOT_READ), total: all.length };
}

// A refused document was never read, so its kind is the one a new link starts with: terms. Its address often says
// better, as facebook.com/privacy/policy does (the PO, 23 Dec 2026).
const PRIVACY_ADDRESS = /privacy|datenschutz|privacidad|confidentialit|privacybeleid|privatsphare/i;
export const kindFromAddress = (url: string, kind: DocType): DocType => {
  try {
    return kind === "terms" && PRIVACY_ADDRESS.test(new URL(url).pathname) ? "privacy" : kind;
  } catch {
    return kind;
  }
};

// How often each entry's page was opened: lookups, counted as Trending counts views, never an admin's or a robot's.
export async function lookupsOf(db: SupabaseClient, ids: string[]): Promise<Map<string, number>> {
  const sums = new Map<string, number>();
  if (!ids.length) return sums;
  const { data } = await db.from("document_views").select("document_id, views").in("document_id", ids);
  for (const r of data ?? []) sums.set(r.document_id, (sums.get(r.document_id) ?? 0) + Number(r.views));
  return sums;
}

export async function loadNotRead(db: SupabaseClient, opts: { lookups?: boolean } = {}): Promise<NotReadDoc[]> {
  const { data, error } = await db.from("documents").select(NOT_READ_COLUMNS).eq("site_refused", true).eq("status", "failed");
  if (error) throw new Error(`Not read list failed: ${error.message}`);
  const docs = ((data ?? []) as NotReadDoc[]).map((d) => ({ ...d, doc_type: kindFromAddress(d.url, d.doc_type) }));
  if (!opts.lookups) return docs;
  // A nicety: if the counts cannot be read, the list shows by name.
  const sums = await lookupsOf(db, docs.map((d) => d.id)).catch(() => new Map<string, number>());
  return docs.map((d) => ({ ...d, lookups: sums.get(d.id) ?? 0 }));
}

// The nightly job: checks again the entries whose check is old, a few at a time.
export const RECHECK_AT_ONCE = 10;
export async function recheckOld(db: SupabaseClient, now = Date.now()) {
  // Never checked first, so a new entry is listed by the next night; then the oldest checks.
  const old = (await loadNotRead(db))
    .filter((d) => mayList(d) && !isHomePage(d.url) && isStale(d.refusal_checked_at, now))
    .sort((a, b) => (a.refusal_checked_at ? Date.parse(a.refusal_checked_at) : 0) - (b.refusal_checked_at ? Date.parse(b.refusal_checked_at) : 0))
    .slice(0, RECHECK_AT_ONCE);
  for (const d of old) await recheck(db, d, now);
  return old.length;
}
