import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BOT = "TermsRankBot";
const AGENT = `${BOT}/1.0 (reads public terms pages once; Supabase Builder Day project)`;
const MAX_BYTES = 3_000_000;

// A refusal carries a sentence that is safe to show a visitor.
export class Refused extends Error {}

function isPrivate(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224;
}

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
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((r) => r.address);
  if (!ips.length || ips.some(isPrivate)) throw new Refused("We cannot read that address.");
  return url;
}

// Reads robots.txt. Our own name first, then the rules for everyone.
async function robotsAllows(url: URL) {
  let text = "";
  try {
    const res = await fetch(`${url.origin}/robots.txt`, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return true;
    text = await res.text();
  } catch {
    return true;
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
    const pattern = new RegExp("^" + rule.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (pattern.test(path) && (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow))) best = rule;
  }
  return best ? best.allow : true;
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

// One polite fetch. No scripts are run.
export async function fetchDocument(raw: string) {
  const url = await checkedUrl(raw);
  if (!(await robotsAllows(url))) throw new Refused("This site asks robots not to read that page.");
  let res: Response;
  try {
    res = await fetch(url, { headers: { "user-agent": AGENT, accept: "text/html,text/plain" }, redirect: "follow", signal: AbortSignal.timeout(20000) });
  } catch {
    throw new Refused("The page did not answer in time.");
  }
  if ([401, 403, 429, 451].includes(res.status)) throw new Refused("The site refused our reader.");
  if (!res.ok) throw new Refused("We could not open that page.");
  if (/tdm-reservation\s*[:=]?\s*1/i.test(res.headers.get("tdm-reservation") === "1" ? "tdm-reservation: 1" : "")) throw new Refused("This site reserves its text from machine reading.");
  const type = res.headers.get("content-type") ?? "";
  if (!/text\/(html|plain)/.test(type)) throw new Refused("That address is not a web page we can read.");
  const html = (await res.text()).slice(0, MAX_BYTES);
  if (/<meta[^>]+name=["']tdm-reservation["'][^>]+content=["']1["']/i.test(html)) throw new Refused("This site reserves its text from machine reading.");
  const title = htmlToText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const text = type.includes("plain") ? html : htmlToText(html);
  const words = countWords(text);
  if (words < 200) throw new Refused("We found too little text on that page.");
  return { url: res.url || url.toString(), title, text, words };
}
