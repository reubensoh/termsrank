import { checkedUrl, pageStatus, robotsRule, tdmRule } from "./fetch-doc";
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
