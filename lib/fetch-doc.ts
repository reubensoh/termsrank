import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivate } from "./address";
import { BOT, get, PrivateAddress, type Got } from "./net-get";

const MAX_BYTES = 3_000_000;
const SITE_FILE_BYTES = 500_000;
const MAX_REDIRECTS = 5;
const BUDGET_MS = 60_000; // the whole attempt, every hop and site file included
const PAGE_MS = 20_000;
const FILE_MS = 8_000;
const DNS_MS = 5_000;

// A refusal carries a sentence that is safe to show a visitor.
export class Refused extends Error {}
// The site itself said no: robots.txt, a reservation, or a refusal. A tester may not paste such a page.
export class SiteRefused extends Refused {}

export async function checkedUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Refused("That is not a full web address.");
  }
  if (url.protocol !== "https:") throw new Refused("We only read https addresses.");
  url.hash = "";
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Refused("We cannot read that address.");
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
  let text = "";
  try {
    const res = await siteFile(url, "/robots.txt", a);
    if (res.status >= 500 || res.status === 429) return false;
    if (res.status < 200 || res.status >= 300) return true;
    text = res.text;
  } catch {
    return false;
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
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      if (value) current.rules.push({ allow: key === "allow", path: value });
      lastWasAgent = false;
    }
  }
  const group = groups.find((g) => g.agents.includes(BOT.toLowerCase())) ?? groups.find((g) => g.agents.includes("*"));
  if (!group) return true;
  const path = url.pathname + url.search;
  let best: { allow: boolean; path: string } | null = null;
  for (const rule of group.rules) {
    const matches = rule.path.endsWith("$") ? globMatch(rule.path.slice(0, -1), path) : globMatch(rule.path + "*", path);
    if (matches && (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow))) best = rule;
  }
  return best ? best.allow : true;
}

// The site's text and data mining file (TDMRep, /.well-known/tdmrep.json). A matching rule that reserves its text
// refuses. No file, or one we cannot read, declares nothing; the header and the meta tag are still checked.
export async function tdmReserved(url: URL, a: Attempt = attempt()) {
  try {
    const res = await siteFile(url, "/.well-known/tdmrep.json", a);
    if (res.status < 200 || res.status >= 300) return false;
    const rules: unknown = JSON.parse(res.text);
    if (!Array.isArray(rules)) return false;
    return rules.some((r) => {
      if (!r || typeof r !== "object") return false;
      const { location, "tdm-reservation": reserved } = r as { location?: unknown; "tdm-reservation"?: unknown };
      return Number(reserved) === 1 && typeof location === "string" && globMatch(location, url.pathname);
    });
  } catch {
    return false;
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", copy: "©" };

export function htmlToText(html: string) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe|template|button|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h[1-6][^>]*>/gi, "\n\n## ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol|table|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;

// One polite fetch. No scripts are run. Every address on the way, redirects included, passes the same checks:
// https, not a private address (checked again as we connect), robots.txt and the site's text and data mining file.
// A refusal stops the attempt. The whole attempt has one time budget.
export async function fetchDocument(raw: string) {
  const a = attempt();
  let url = await checkedUrl(raw);
  let res: Got | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await robotsAllows(url, a))) throw new SiteRefused("This site asks robots not to read that page.");
    if (await tdmReserved(url, a)) throw new SiteRefused("This site reserves its text from machine reading.");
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
  if (res.header("tdm-reservation") === "1") throw new SiteRefused("This site reserves its text from machine reading.");
  const type = res.header("content-type") ?? "";
  if (!/text\/(html|plain)/.test(type)) throw new Refused("That address is not a web page we can read.");
  let html: string;
  try {
    html = await res.text(MAX_BYTES);
  } catch {
    throw new Refused("The page did not answer in time.");
  }
  if (/<meta[^>]+name=["']tdm-reservation["'][^>]+content=["']1["']/i.test(html)) throw new SiteRefused("This site reserves its text from machine reading.");
  const title = htmlToText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const text = type.includes("plain") ? html : htmlToText(html);
  const words = countWords(text);
  if (words < 200) throw new Refused("We found too little text on that page.");
  return { url: url.toString(), title, text, words };
}
