import { isUpcoming, todayUtc } from "./dates";
import { ADMIN_VERSIONS, startsOn } from "./copy";

// Admin: two versions of one document both show as read, so each says when it applies. A version not yet in force
// says "From" its date; the one it replaces says "Until" the day before, since it still applies today. Once the newer
// one is in force, the older says "Replaced". Depth puts a newer version above the one it replaces.
type Version = { id: string; replaces?: string | null; effective_on?: string | null };

const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export function versionLines(all: Version[], today = todayUtc()) {
  const byId = new Map(all.map((d) => [d.id, d]));
  // The newest version that replaces each one, and how many newer versions sit above it.
  const newerOf = new Map<string, Version>();
  for (const d of all) {
    if (!d.replaces || d.replaces === d.id) continue;
    const seen = newerOf.get(d.replaces);
    if (!seen || (d.effective_on ?? "") > (seen.effective_on ?? "")) newerOf.set(d.replaces, d);
  }
  const depth = (id: string) => {
    let n = 0;
    for (let at = newerOf.get(id), seen = new Set([id]); at && !seen.has(at.id); at = newerOf.get(at.id)) {
      seen.add(at.id);
      n++;
    }
    return n;
  };
  const line = (id: string) => {
    const d = byId.get(id);
    if (!d) return null;
    const newer = newerOf.get(id);
    if (newer) return newer.effective_on && isUpcoming(newer, today) ? ADMIN_VERSIONS.until(short(dayBefore(newer.effective_on))) : ADMIN_VERSIONS.replaced;
    if (d.effective_on && isUpcoming(d, today)) return startsOn(short(d.effective_on));
    return null;
  };
  return { line, depth };
}
