import { cleanAddress } from "./repeats";

// How an address is shown, never how it is linked: the link always keeps the full address.
export function shortUrl(url: string) {
  return url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

export function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return null;
  }
}

// The address a source link opens: tracking parameters and any #part taken off, as when a link is saved. A link found
// on a home page is stored as found, so it is cleaned here, where it is drawn (28 Dec 2026).
export function sourceHref(url: string) {
  try {
    return cleanAddress(url);
  } catch {
    return url;
  }
}

// Links straight to the quoted line in the source page.
export function fragment(url: string, quote: string) {
  const w = quote.split(/\s+/).filter(Boolean);
  const enc = (s: string) => encodeURIComponent(s).replace(/-/g, "%2D");
  if (w.length <= 8) return `${url}#:~:text=${enc(w.join(" "))}`;
  return `${url}#:~:text=${enc(w.slice(0, 4).join(" "))},${enc(w.slice(-4).join(" "))}`;
}
