import { checkedUrl, robotsRule, tdmRule } from "./fetch-doc";
import { siteOf } from "./sites";

// Documents we did not read: only those whose site publishes a rule against automated reading, which anyone can check.
// A site that only turned our reader away (401, 403, 429 or 451) is never listed: that comes from bot protection, rate
// limits, sign-in walls or our network address, and is no rule the site published.
export type NotReadReason = "robots_all" | "robots_ours" | "tdm";
export type NotReadRule = { reason: NotReadReason; rule: string };

// Checks the site's published rules again, now. Null when it no longer asks us not to read the page, or never did.
export async function checkRefusal(raw: string): Promise<NotReadRule | null> {
  let url: URL;
  try {
    url = await checkedUrl(raw);
  } catch {
    return null;
  }
  const robots = await robotsRule(url);
  if (!robots.allowed && robots.for && robots.line) return { reason: robots.for === "ours" ? "robots_ours" : "robots_all", rule: robots.line };
  const tdm = await tdmRule(url);
  return tdm ? { reason: "tdm", rule: tdm } : null;
}

// Checked again when the last check is older than this.
export const RECHECK_DAYS = 7;
export const isStale = (checkedAt: string | null, now = Date.now()) => !checkedAt || now - Date.parse(checkedAt) > RECHECK_DAYS * 86_400_000;

type Candidate = { url: string; status: string; site_refused: boolean | null; created_by: string | null };
// Only a link an admin added, so a stranger cannot get a site listed, and only a company's own site, never a shared host.
export const mayList = (d: Candidate, admins: Set<string>) =>
  d.status === "failed" && !!d.site_refused && !!d.created_by && admins.has(d.created_by) && !!siteOf(d.url);
