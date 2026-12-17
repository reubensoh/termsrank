// A page's HTML to plain text. Every step moves forward once through the page, so no page can stall the server.

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", copy: "©" };
const DROPPED = /<(script|style|noscript|svg|nav|footer|header|form|iframe|template|button|select)\b/gi;

// Same length as the original, so a place found in one is the same place in the other.
const lower = (s: string) => s.replace(/[A-Z]+/g, (x) => x.toLowerCase());

// Characters the database cannot hold, and halves of a pair.
export const cleanText = (s: string) => s.replace(/\0/g, "").replace(/\p{Surrogate}/gu, "�");

function dropComments(html: string) {
  let out = "", at = 0;
  for (;;) {
    const open = html.indexOf("<!--", at);
    const close = open < 0 ? -1 : html.indexOf("-->", open + 4);
    if (close < 0) return out + html.slice(at);
    out += html.slice(at, open) + " ";
    at = close + 3;
  }
}

// Whole elements that are not the document: scripts, menus, forms. One that never closes is left to the tag step.
function dropElements(html: string) {
  const low = lower(html);
  const unclosed = new Set<string>();
  let out = "", at = 0;
  for (const m of html.matchAll(DROPPED)) {
    const name = m[1].toLowerCase();
    if (m.index < at || unclosed.has(name)) continue;
    const close = low.indexOf(`</${name}>`, m.index + m[0].length);
    if (close < 0) {
      unclosed.add(name);
      continue;
    }
    out += html.slice(at, m.index) + " ";
    at = close + name.length + 3;
  }
  return out + html.slice(at);
}

// Replaces each tag that starts with `start`, up to the next ">".
function swapTags(html: string, start: RegExp, put: string) {
  let out = "", at = 0;
  for (const m of html.matchAll(start)) {
    if (m.index < at) continue;
    const close = html.indexOf(">", m.index + m[0].length);
    if (close < 0) break;
    out += html.slice(at, m.index) + put;
    at = close + 1;
  }
  return out + html.slice(at);
}

const character = (code: number) => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : " ");

export function htmlToText(html: string) {
  let s = dropElements(dropComments(html));
  s = swapTags(s, /<h[1-6]/gi, "\n\n## ");
  s = s.replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol|table|blockquote)>/gi, "\n").replace(/<br\s*\/?>/gi, "\n");
  s = swapTags(s, /<li/gi, "\n- ");
  s = swapTags(s, /<[^>]/g, " ");
  s = s
    .replace(/&#(\d{1,9});/g, (_, d) => character(Number(d)))
    .replace(/&#x([0-9a-f]{1,8});/gi, (_, h) => character(parseInt(h, 16)))
    .replace(/&([a-z]{1,32});/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[ \t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
  return cleanText(s).trim();
}

export function titleOf(html: string) {
  const open = html.search(/<title/i);
  const start = open < 0 ? -1 : html.indexOf(">", open);
  if (start < 0) return "";
  const rest = html.slice(start + 1);
  const end = rest.search(/<\/title>/i);
  return end < 0 ? "" : htmlToText(rest.slice(0, end));
}

// The page's own reservation: <meta name="tdm-reservation" content="1">, its parts in any order, quoted or not.
export function metaReserved(html: string) {
  for (const m of html.matchAll(/<meta\b/gi)) {
    const tag = html.slice(m.index, m.index + 1000).split(">", 1)[0];
    const part = (name: string) => tag.match(new RegExp(`\\s${name}\\s{0,9}=\\s{0,9}(?:"([^"]*)"|'([^']*)'|([^\\s"'/]+))`, "i"))?.slice(1).find((x) => x != null)?.trim();
    if (part("name")?.toLowerCase() === "tdm-reservation" && part("content") === "1") return true;
  }
  return false;
}
