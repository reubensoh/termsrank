// A document's address on our site: its host and the end of its path, plus four random characters.
export function slugFor(url: URL) {
  const host = url.hostname.replace(/^www\./, "");
  const tail = url.pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(-40);
  return `${host}-${tail || "home"}`.toLowerCase().slice(0, 80) + "-" + Math.random().toString(36).slice(2, 6);
}
