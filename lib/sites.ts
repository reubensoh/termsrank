import { getDomain, getDomainWithoutSuffix } from "tldts";

// A company's name comes from its web address, never from the page alone (the security audit, 18 Dec; the PO, 19 Dec).
// A page can say anything about who wrote it. A page on apple.com can only have been put there by Apple.

// Hosts where anyone can publish a page. A page there proves nothing about who wrote it, so a reading from one always
// waits for a person, and never names the host's own company.
const SHARED_HOSTS = [
  /(^|\.)docs\.google\.com$/,
  /(^|\.)sites\.google\.com$/,
  /(^|\.)drive\.google\.com$/,
  /(^|\.)storage\.googleapis\.com$/,
  /(^|\.)github\.com$/,
  /(^|\.)githubusercontent\.com$/,
  /(^|\.)gitlab\.com$/,
  /(^|\.)medium\.com$/,
  /(^|\.)substack\.com$/,
  /(^|\.)notion\.so$/,
  /(^|\.)termly\.io$/,
  /(^|\.)iubenda\.com$/,
  /(^|\.)termsfeed\.com$/,
  /(^|\.)privacypolicies\.com$/,
  /(^|\.)websitepolicies\.com$/,
  /(^|\.)getterms\.io$/,
  /(^|\.)pastebin\.com$/,
  /(^|\.)dropboxusercontent\.com$/,
  /(^|\.)s3\.amazonaws\.com$/,
  /(^|\.)blob\.core\.windows\.net$/,
  /(^|\.)wordpress\.com$/,
  /(^|\.)blogspot\.com$/,
  /(^|\.)wixsite\.com$/,
  /(^|\.)squarespace\.com$/,
  /(^|\.)webflow\.io$/,
  /(^|\.)carrd\.co$/,
];

const hostOf = (url: string) => new URL(url).hostname.toLowerCase().replace(/\.$/, "");

// The site a page belongs to: the part of the address its owner registered (legal.apple.com is apple.com; a page on
// someone.github.io is someone.github.io). None for shared hosts and bare IP addresses.
export function siteOf(url: string): string | null {
  const host = hostOf(url);
  if (SHARED_HOSTS.some((h) => h.test(host))) return null;
  return getDomain(host, { allowPrivateDomains: true }) ?? null;
}

// The brand a site's card shows (the PO, 24 Dec 2026): its address without the ending, facebook.com and huggies.com.my
// as Facebook and Huggies. A name a person gave the document, with no dot in it, wins: eBay stays eBay.
export function brandOf(url: string, company?: string | null): string {
  const named = (company ?? "").trim();
  if (named && !named.includes(".")) return named;
  let label: string | null = null;
  try {
    label = getDomainWithoutSuffix(hostOf(url), { allowPrivateDomains: true });
  } catch {
    label = null;
  }
  const name = label || named || url;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Words a company's web address often adds around its name: getrezonate.com is Rezonate's.
const ADDED_BEFORE = /^(get|try|use|join|go|my|the|hello|meet)(?=[a-z0-9]{3})/;
const ADDED_AFTER = /(?<=[a-z0-9]{3})(app|hq|inc|official|online|global)$/;
const squash = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

// Whether a name is the site's own: its address, without the ending and the usual added words, spells the name and
// nothing more (the PO, 22 Dec 2026, no person needed). "google-terms.com" never fits "Google".
export function nameFitsSite(name: string, url: string): boolean {
  const site = siteOf(url);
  const wanted = squash(name);
  if (!site || wanted.length < 3) return false;
  const label = squash(site.slice(0, site.indexOf(".") < 0 ? undefined : site.indexOf(".")));
  const forms = new Set([label, label.replace(ADDED_BEFORE, ""), label.replace(ADDED_AFTER, ""), label.replace(ADDED_BEFORE, "").replace(ADDED_AFTER, "")]);
  return forms.has(wanted);
}

type Published = { url: string; company: string; status: string; awaiting_check: boolean; read_at?: string | null };

// The name a person has already given this site: the latest published reading on the same site. None when nobody has
// published a reading from it yet, or when the page is on a shared host.
export function knownName(url: string, docs: Published[]): string | null {
  return siteNames(url, docs)[0] ?? null;
}

// Every name the site's published readings carry, newest first, each once. One site can hold several services:
// google.com has Google, Google Play and Gemini (30 Dec 2026).
export function siteNames(url: string, docs: Published[]): string[] {
  const site = siteOf(url);
  if (!site) return [];
  const names = docs
    .filter((d) => d.status === "done" && !d.awaiting_check && d.company.trim() !== "" && siteOf(d.url) === site)
    .sort((a, b) => String(b.read_at ?? "").localeCompare(String(a.read_at ?? "")))
    .map((d) => d.company.trim());
  return names.filter((n, i) => names.findIndex((m) => sameName(m, n)) === i);
}

// A name without the words that only say what kind of company it is: "Shop Pte. Ltd." is Shop.
const LEGAL_END = /[\s,]+(inc|llc|ltd|limited|corp|corporation|co|company|gmbh|ag|sa|plc|pte|bv|pty)\.?$/i;
const bare = (name: string) => {
  let n = name.trim();
  for (let was = ""; was !== n; ) {
    was = n;
    n = n.replace(LEGAL_END, "").trim();
  }
  return squash(n);
};
export const sameName = (a: string, b: string) => bare(a) !== "" && bare(a) === bare(b);

// The name a member's link takes (the PO, 30 Dec 2026). A page can say it is anyone's, so the reader's name stands
// only when a person already gave the site that name, or, for a site nobody has published, when it is the site's own
// address. Otherwise one of us names it. A site's newest name never passes to another page of it: Apple's Media
// Services terms named "Apple Media Services" must not name Apple's privacy policy.
// "other" means the site is published under other names, listed in "names".
export type LinkName = { company: string; held: "name" | "other" | null; names: string[] };
export function nameForLink(readerName: string, url: string, docs: Published[]): LinkName {
  const said = readerName.trim();
  const names = siteNames(url, docs);
  const match = names.find((n) => sameName(n, said));
  if (match) return { company: match, held: null, names };
  if (names.length) return { company: said, held: "other", names };
  return { company: said, held: nameFitsSite(said, url) ? null : "name", names };
}
