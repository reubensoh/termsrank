import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivate } from "./address";
import { cleanText, htmlToText, metaReserved, titleOf } from "./html";
import { leftOut } from "./left-out";
import { homePageLinks, type Found } from "./find-legal";
import { FIND_TERMS } from "./copy";
import { BOT, get, PrivateAddress, type Got } from "./net-get";

const MAX_BYTES = 3_000_000;
const SITE_FILE_BYTES = 500_000;
const MAX_REDIRECTS = 5;
const MAX_ADDRESS = 4000; // characters
const BUDGET_MS = 60_000; // the whole attempt, every hop and site file included
const PAGE_MS = 20_000;
const FILE_MS = 8_000;
const DNS_MS = 5_000;

// A refusal carries a sentence that is safe to show a visitor.
export class Refused extends Error {}
// The site itself said no: robots.txt, a reservation, or a refusal. A tester may not paste such a page.
export class SiteRefused extends Refused {}
// What a reading records when a site reserves its text from machine reading. No one is invited to paste such a page.
export const TDM_REFUSAL = "This site reserves its text from machine reading.";
// Not terms or a privacy policy, but a page that links to them: those are read instead (the PO, 22 Dec 2026).
export class HomePage extends Refused {
  constructor(public found: Found) {
    super(FIND_TERMS.notLegal);
  }
}

// The checks that need no lookup: a full https address, no name, password or port, not a local name.
export function plainUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Refused("That is not a full web address.");
  }
  if (url.protocol !== "https:") throw new Refused("We only read https addresses.");
  url.hash = "";
  // A name before an @ can dress one site up as another, and may be a real password. No terms page needs either, or a
  // port of its own.
  if (url.username || url.password || url.port || url.href.length > MAX_ADDRESS) throw new Refused("We cannot read that address.");
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Refused("We cannot read that address.");
  return url;
}

export async function checkedUrl(raw: string) {
  const url = plainUrl(raw);
  const host = url.hostname;
  const bare = host.replace(/^\[|\]$/g, "");
  const answer = lookup(host, { all: true }).catch(() => []);
  const late = new Promise<[]>((r) => setTimeout(() => r([]), DNS_MS).unref());
  const ips = isIP(bare) ? [bare] : (await Promise.race([answer, late])).map((r) => r.address);
  if (!ips.length || ips.some(isPrivate)) throw new Refused("We cannot read that address.");
  return url;
}

// Matches a path against a pattern where * is any run of characters. Linear in practice, never a regular
// expression, so a site's pattern cannot stall the server.
export function globMatch(pattern: string, text: string) {
  const p = pattern.replace(/\*+/g, "*");
  if (p.length > 2048 || text.length > 8192) return false;
  let pi = 0, ti = 0, star = -1, mark = 0;
  while (ti < text.length) {
    if (pi < p.length && p[pi] !== "*" && p[pi] === text[ti]) {
      pi++;
      ti++;
    } else if (pi < p.length && p[pi] === "*") {
      star = pi++;
      mark = ti;
    } else if (star >= 0) {
      pi = star + 1;
      ti = ++mark;
    } else return false;
  }
  while (pi < p.length && p[pi] === "*") pi++;
  return pi === p.length;
}

// One spelling for a path and for a site's pattern: "%7E" and "~" are the same, and so are "é" and "%C3%A9".
const spelling = (s: string) =>
  s
    .replace(/[^\x21-\x7e]+/g, (x) => encodeURIComponent(cleanText(x)))
    .replace(/%[0-9a-f]{2}/gi, (x) => {
      const c = String.fromCharCode(parseInt(x.slice(1), 16));
      return /[A-Za-z0-9._~-]/.test(c) ? c : x.toUpperCase();
    });

// How robots.txt and the text and data mining file both match: from the start of the path, * for anything, and $ at
// the end for the end of the path.
export function pathMatches(pattern: string, path: string) {
  const ends = pattern.endsWith("$");
  const p = spelling(ends ? pattern.slice(0, -1) : pattern).replace(/\$/g, "%24");
  return globMatch(ends ? p : `${p}*`, spelling(path).replace(/\$/g, "%24").replace(/\*/g, "%2A"));
}

// One attempt shares a time budget and remembers each site's files, so a redirect back to a site asks nothing twice.
type Attempt = { budget: AbortSignal; files: Map<string, Promise<{ status: number; text: string }>> };
const attempt = (): Attempt => ({ budget: AbortSignal.timeout(BUDGET_MS), files: new Map() });
const within = (a: Attempt, ms: number) => AbortSignal.any([a.budget, AbortSignal.timeout(ms)]);

// A small file from the site (robots.txt, tdmrep.json). Redirects are followed by hand, each address checked first.
function siteFile(url: URL, path: string, a: Attempt) {
  const key = url.origin + path;
  if (!a.files.has(key))
    a.files.set(
      key,
      (async () => {
        let at = new URL(path, url.origin);
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
          const res = await get(at, { accept: "*/*", signal: within(a, FILE_MS) });
          const next = res.status >= 300 && res.status < 400 ? res.header("location") : null;
          if (!next) return { status: res.status, text: res.status >= 200 && res.status < 300 ? await res.text(SITE_FILE_BYTES) : (res.discard(), "") };
          res.discard();
          at = await checkedUrl(URL.canParse(next, at) ? new URL(next, at).toString() : "");
        }
        throw new Refused("Too many redirects.");
      })(),
    );
  return a.files.get(key)!;
}

// Reads robots.txt. Our own name first, then the rules for everyone.
// As the robots standard says: no file (a 4xx answer) means allowed. A server error, too many requests (429), or no
// answer means not allowed.
export async function robotsAllows(url: URL, a: Attempt = attempt()) {
  return (await robotsRule(url, a)).allowed;
}

// The robots.txt decision, with the rule that made it: whether the rule names our reader or every reader, and its line.
// A refusal with no rule (a server error, too many requests, no answer) has no line: the site published no rule.
// "others" counts the readers the file names and lets read the page, when a rule for every reader keeps ours out.
export type RobotsRule = { allowed: boolean; for: "ours" | "all" | null; line: string | null; others?: number };
// "bot" is the reader the rule is asked for: ours by default, or the Archive's own (29 Dec 2026).
export async function robotsRule(url: URL, a: Attempt = attempt(), bot: string = BOT): Promise<RobotsRule> {
  let text = "";
  try {
    const res = await siteFile(url, "/robots.txt", a);
    if (res.status >= 500 || res.status === 429) return { allowed: false, for: null, line: null };
    if (res.status < 200 || res.status >= 300) return { allowed: true, for: null, line: null };
    text = res.text;
  } catch {
    return { allowed: false, for: null, line: null };
  }
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let current: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const line of text.split(/\r?\n/)) {
    const clean = line.split("#")[0].trim();
    const at = clean.indexOf(":");
    if (at < 0) continue;
    const key = clean.slice(0, at).trim().toLowerCase();
    const value = clean.slice(at + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.split("/")[0].trim().toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      if (value) current.rules.push({ allow: key === "allow", path: value });
      lastWasAgent = false;
    }
  }
  // A file may name the same robot twice. The standard says those rules count together.
  const named = groups.filter((g) => g.agents.includes(bot.toLowerCase()));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const path = url.pathname + url.search;
  const decide = (list: { allow: boolean; path: string }[]) => {
    let best: { allow: boolean; path: string } | null = null;
    for (const rule of list) {
      if (pathMatches(rule.path, path) && (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow))) best = rule;
    }
    return best;
  };
  const best = decide(rules);
  if (!best) return { allowed: true, for: null, line: null };
  const agent = named.length ? bot : "*";
  const line = `User-agent: ${agent} / ${best.allow ? "Allow" : "Disallow"}: ${best.path}`;
  if (named.length || best.allow) return { allowed: best.allow, for: named.length ? "ours" : "all", line };
  // The readers this file names and lets read the page, each counted once, with all its rules together.
  const agents = new Set(groups.flatMap((g) => g.agents).filter((n) => n && n !== "*"));
  let others = 0;
  for (const name of agents) {
    const own = decide(groups.filter((g) => g.agents.includes(name)).flatMap((g) => g.rules));
    if (!own || own.allow) others++;
  }
  return { allowed: false, for: "all", line, others };
}

// The page's own answer to our reader, with no redirect followed: for the list of sites that block it.
export async function pageStatus(url: URL, a: Attempt = attempt()) {
  const res = await get(url, { accept: "text/html,text/plain", signal: within(a, PAGE_MS) });
  res.discard();
  return res.status;
}

// The site's text and data mining file (TDMRep, /.well-known/tdmrep.json). The first rule that matches decides, as its
// standard says. No file, or one we cannot read, declares nothing; the header and the meta tag are still checked.
export async function tdmReserved(url: URL, a: Attempt = attempt()) {
  return (await tdmRule(url, a)) !== null;
}

// The rule in the site's text and data mining file that reserves this page, as its location, or null.
export async function tdmRule(url: URL, a: Attempt = attempt()): Promise<string | null> {
  try {
    const res = await siteFile(url, "/.well-known/tdmrep.json", a);
    if (res.status < 200 || res.status >= 300) return null;
    const rules: unknown = JSON.parse(res.text);
    if (!Array.isArray(rules)) return null;
    const first = rules.find((r) => {
      const location = (r as { location?: unknown } | null)?.location;
      if (typeof location !== "string" || !location) return false;
      const pattern = /^[/*]/.test(location) ? location : `/${location}`;
      return pathMatches(pattern, url.pathname) || pathMatches(pattern, url.pathname + url.search);
    });
    const reserved = Number((first as { "tdm-reservation"?: unknown } | undefined)?.["tdm-reservation"]) === 1;
    return reserved ? `tdmrep.json location: ${String((first as { location: string }).location)}, tdm-reservation: 1` : null;
  } catch {
    return null;
  }
}

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

// One polite fetch. No scripts are run. Every address on the way, redirects included, passes the same checks:
// https, not a private address (checked again as we connect), robots.txt and the site's text and data mining file.
// A refusal stops the attempt. The whole attempt has one time budget.
// A page's address after any redirects, its type and its HTML, fetched as our reader fetches: the robots file, the
// text and data mining reservation, the private address guard and the size limit all apply.
export async function openPage(raw: string) {
  const a = attempt();
  let url = await checkedUrl(raw);
  let res: Got | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (leftOut(url.toString())) throw new Refused("We cannot read that address.");
    if (!(await robotsAllows(url, a))) throw new SiteRefused("This site asks robots not to read that page.");
    if (await tdmReserved(url, a)) throw new SiteRefused(TDM_REFUSAL);
    try {
      res = await get(url, { accept: "text/html,text/plain", signal: within(a, PAGE_MS) });
    } catch (e) {
      if (e instanceof PrivateAddress) throw new Refused("We cannot read that address.");
      throw new Refused("The page did not answer in time.");
    }
    const next = res.status >= 300 && res.status < 400 ? res.header("location") : null;
    if (!next) break;
    res.discard();
    if (hop === MAX_REDIRECTS) throw new Refused("We could not open that page.");
    url = await checkedUrl(URL.canParse(next, url) ? new URL(next, url).toString() : "");
  }
  if (!res) throw new Refused("We could not open that page.");
  if ([401, 403, 429, 451].includes(res.status)) throw new SiteRefused("The site refused our reader.");
  if (res.status < 200 || res.status >= 300) throw new Refused("We could not open that page.");
  if (res.header("tdm-reservation")?.split(",").some((v) => v.trim() === "1")) throw new SiteRefused(TDM_REFUSAL);
  const type = res.header("content-type") ?? "";
  if (!/text\/(html|plain)/.test(type)) throw new Refused("That address is not a web page we can read.");
  let html: string;
  try {
    html = await res.text(MAX_BYTES);
  } catch {
    throw new Refused("The page did not answer in time.");
  }
  if (metaReserved(html)) throw new SiteRefused(TDM_REFUSAL);
  return { url, type, html };
}

export async function fetchDocument(raw: string) {
  const { url, type, html } = await openPage(raw);
  const title = titleOf(html);
  const text = type.includes("plain") ? cleanText(html) : htmlToText(html);
  // A page that is not terms or a privacy policy is never read: its own legal pages are, or nothing is.
  const legal = type.includes("plain") ? null : homePageLinks(url.toString(), title, text, html);
  if (legal === "none") throw new Refused(FIND_TERMS.none);
  if (legal) throw new HomePage(legal);
  const words = countWords(text);
  if (words < 200) throw new Refused("We found too little text on that page.");
  return { url: url.toString(), title, text, words };
}
