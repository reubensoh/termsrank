import { siteOf } from "./sites";

// A link to a home page, or any page that is not terms or a privacy policy, leads to the site's own terms and privacy
// policy, found in its links (the PO, 22 Dec 2026). Plain code: no AI is asked, and nothing is spent until a legal page
// is read. Every step moves forward once through the page, so no page can stall the server.

export type Found = { terms: string | null; privacy: string | null };

const LEGAL_PATH = /(terms|tos|legal|privacy|policy|policies|conditions|agreement|eula|notice|datenschutz|agb|cgu|cgv)/i;
const LEGAL_TITLE = /(terms|privacy|policy|policies|conditions|agreement|legal|notice)/i;
const LEGAL_WORDS = /\b(agree(?:ment)?|liabilit(?:y|ies)|govern(?:ing|ed) by|arbitration|personal (?:data|information)|warrant(?:y|ies)|indemnif\w*|terminat\w*|jurisdiction|shall)\b/gi;
const ENOUGH_LEGAL_WORDS = 15;

// A page that reads as terms or a privacy policy: by its address, its title, or the words in it.
export function looksLegal(url: string, title: string, text: string) {
  let path = "";
  try {
    path = new URL(url).pathname;
  } catch {}
  if (LEGAL_PATH.test(path) || LEGAL_TITLE.test(title)) return true;
  const words = text.slice(0, 40_000).match(LEGAL_WORDS);
  return (words?.length ?? 0) >= ENOUGH_LEGAL_WORDS;
}

const TERMS_TEXT = /^(terms|terms of (service|use)|terms (and|&) conditions|terms (and|&) policies|user agreement|conditions of use|general terms( of use)?|legal terms|tos)$/i;
const PRIVACY_TEXT = /^(privacy|privacy (policy|notice|statement)|data (privacy|protection) (policy|notice))$/i;
const TERMS_PATH = /(^|\/)(terms|tos|terms-of-service|terms-of-use|terms-and-conditions|terms-conditions|user-agreement|conditions-of-use)(\.html?)?\/?$/i;
const PRIVACY_PATH = /(^|\/)(privacy|privacy-policy|privacy-notice|privacy-statement|privacy\/policy)(\.html?)?\/?$/i;
// Other documents a site links to beside its main ones. Never the main terms or privacy policy.
const NOT_MAIN = /(sms|cookie|api|developer|seller|vendor|partner|affiliate|supplement|additional|brand|community|guideline|acceptable|candidate|applicant|recruit|california|ccpa|children|kids|choices|settings|preferences|do-not-sell|accessib|copyright|trademark|refund|shipping)/i;

const ENTITIES: Record<string, string> = { amp: "&", nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">" };
const plain = (s: string) =>
  s
    .replace(/<[^>]{0,500}>/g, " ")
    .replace(/&(\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();

// Bounded: an anchor's text is read up to 300 characters, so a page with no closing tags cannot stall us.
const ANCHOR = /<a\b[^>]{0,2000}?\bhref\s*=\s*(?:"([^"]{1,2000})"|'([^']{1,2000})')[^>]{0,2000}>([\s\S]{0,300}?)<\/a>/gi;

type Candidate = { url: string; score: number; count: number };

function best(list: Candidate[]) {
  return list.sort((a, b) => b.score - a.score || b.count - a.count || a.url.length - b.url.length)[0]?.url ?? null;
}

// The site's main terms and privacy policy, from the links on a page. Only links on the same site, over https.
export function legalLinks(html: string, pageUrl: string): Found {
  const site = siteOf(pageUrl);
  const terms = new Map<string, Candidate>();
  const privacy = new Map<string, Candidate>();
  if (!site) return { terms: null, privacy: null };
  for (const m of html.matchAll(ANCHOR)) {
    const href = (m[1] ?? m[2] ?? "").replace(/&amp;/g, "&").trim();
    if (!URL.canParse(href, pageUrl)) continue;
    const link = new URL(href, pageUrl);
    if (link.protocol !== "https:" || siteOf(link.toString()) !== site) continue;
    link.hash = "";
    const text = plain(m[3]);
    const path = link.pathname;
    if (NOT_MAIN.test(text) || NOT_MAIN.test(path)) continue;
    const add = (into: Map<string, Candidate>, score: number) => {
      if (score === 0) return;
      const key = link.toString();
      const had = into.get(key);
      into.set(key, { url: key, score: Math.max(score, had?.score ?? 0), count: (had?.count ?? 0) + 1 });
    };
    add(terms, (TERMS_TEXT.test(text) ? 2 : 0) + (TERMS_PATH.test(path) ? 1 : 0));
    add(privacy, (PRIVACY_TEXT.test(text) ? 2 : 0) + (PRIVACY_PATH.test(path) ? 1 : 0));
  }
  return { terms: best([...terms.values()]), privacy: best([...privacy.values()]) };
}

// Every link on a page to the same site, over https, with its words.
export function siteLinks(html: string, pageUrl: string): { url: string; text: string }[] {
  const site = siteOf(pageUrl);
  if (!site) return [];
  const out: { url: string; text: string }[] = [];
  for (const m of html.matchAll(ANCHOR)) {
    const href = (m[1] ?? m[2] ?? "").replace(/&amp;/g, "&").trim();
    if (!URL.canParse(href, pageUrl)) continue;
    const link = new URL(href, pageUrl);
    if (link.protocol !== "https:" || siteOf(link.toString()) !== site) continue;
    link.hash = "";
    out.push({ url: link.toString(), text: plain(m[3]) });
  }
  return out;
}

// Whether a link leads to a legal page or a page of them: by its address or its words. Used to find a site's legal
// hub (apple.com/legal) from its home page.
export const legalLink = (l: { url: string; text: string }) => {
  let path = "";
  try {
    path = new URL(l.url).pathname;
  } catch {}
  return LEGAL_PATH.test(path) || LEGAL_TITLE.test(l.text);
};

export const same = (a: string, b: string) => {
  const key = (u: string) => {
    const x = new URL(u);
    return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}`.toLowerCase();
  };
  try {
    return key(a) === key(b);
  } catch {
    return false;
  }
};

// For a page that is not terms or a privacy policy: the legal pages it links to, or null when it is a legal page.
// "none" means it is not one and links to none.
export function homePageLinks(pageUrl: string, title: string, text: string, html: string): Found | "none" | null {
  if (looksLegal(pageUrl, title, text)) return null;
  const found = legalLinks(html, pageUrl);
  const terms = found.terms && !same(found.terms, pageUrl) ? found.terms : null;
  const privacy = found.privacy && !same(found.privacy, pageUrl) ? found.privacy : null;
  return terms || privacy ? { terms, privacy } : "none";
}
