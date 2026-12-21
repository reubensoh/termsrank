// What the search box was given: a link to read, or words to look for in the tables. "example.com/terms" without
// https:// is still a link. Shared by the server action and the box itself, so both decide the same way.
export function searchQuery(raw: string): { link: string } | { words: string } {
  let q = raw.trim();
  if (!/^https?:\/\//i.test(q) && /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(q)) q = `https://${q}`;
  return /^https?:\/\//i.test(q) ? { link: q } : { words: q };
}
