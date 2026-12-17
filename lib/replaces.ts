import { isUpcoming } from "./dates";

// Which version of a document counts. A newer version points at the one it replaces. Until its date the old one
// stands; from that date on the new one takes its place. Nothing runs on the day: every page works it out.
type Version = { id: string; url: string; replaces?: string | null; effective_on?: string | null };

const latestFirst = (a: Version, b: Version) => (b.effective_on ?? "").localeCompare(a.effective_on ?? "");

// The documents a newer version in force has replaced. They leave the tables, and their pages stay up.
export const replacedIds = (all: Version[]) => new Set(all.filter((d) => d.replaces && !isUpcoming(d)).map((d) => d.replaces!));

// The version before this one, and the one after: the latest in force, or else the next to come.
export function versionsOf<T extends Version>(doc: Version, all: T[]) {
  const older = all.find((d) => d.id === doc.replaces) ?? null;
  const after = all.filter((d) => d.replaces === doc.id && d.id !== doc.id).sort(latestFirst);
  const newer = after.find((d) => !isUpcoming(d)) ?? after.at(-1) ?? null;
  return { older, newer };
}

// Where to read the document itself. A company puts a new version on a page of its own first, then moves it to the
// plain page on its date. So from that date we point at the plain page: the address of the first version we hold.
export function sourceOf(doc: Version, all: Version[]) {
  if (isUpcoming(doc)) return doc.url;
  let at = doc;
  for (const seen = new Set([doc.id]); at.replaces && !seen.has(at.replaces); ) {
    const older = all.find((d) => d.id === at.replaces);
    if (!older) break;
    seen.add(older.id);
    at = older;
  }
  return at.url;
}

// True when pointing `id` at `to` would make a circle.
export function circles(id: string, to: string, all: { id: string; replaces: string | null }[]) {
  const seen = new Set<string>();
  for (let at: string | null | undefined = to; at && !seen.has(at); at = all.find((d) => d.id === at)?.replaces) {
    if (at === id) return true;
    seen.add(at);
  }
  return false;
}
