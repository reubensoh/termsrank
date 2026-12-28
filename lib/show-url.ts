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
