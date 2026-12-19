import { getDomain } from "tldts";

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

type Published = { url: string; company: string; status: string; awaiting_check: boolean; read_at?: string | null };

// The name a person has already given this site: the latest published reading on the same site. None when nobody has
// published a reading from it yet, or when the page is on a shared host.
export function knownName(url: string, docs: Published[]): string | null {
  const site = siteOf(url);
  if (!site) return null;
  const mine = docs
    .filter((d) => d.status === "done" && !d.awaiting_check && d.company.trim() !== "" && siteOf(d.url) === site)
    .sort((a, b) => String(b.read_at ?? "").localeCompare(String(a.read_at ?? "")));
  return mine[0]?.company.trim() ?? null;
}
