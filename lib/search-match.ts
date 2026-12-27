// Search matching (the PO, 28 Dec 2026). Case, accents and punctuation are ignored, and every word typed must start a
// word somewhere in what we hold of a document: its company, title, industry, region or web address. So "muse",
// "Muse AI", "muse.ai" and "muse terms" all find Muse, and "spot" finds Spotify.
export const searchWords = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

export function matchesAll(term: string, fields: (string | null | undefined)[]) {
  const want = searchWords(term);
  if (!want.length) return false;
  const have = searchWords(fields.filter(Boolean).join(" "));
  return want.every((w) => have.some((h) => h.startsWith(w)));
}
