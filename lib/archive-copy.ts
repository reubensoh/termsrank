import { AGENT } from "./net-get";
import type { serverClient } from "./supabase/server";

// An independent copy of each page we read (the PO, 29 Dec 2026): the Internet Archive's Wayback Machine saves its own
// copy, and we keep its address and time with that version, privately. If a company changes its page and then disputes
// a reading, the copy is a record no one can say we edited.
// Off until it is cleared to send page addresses to the Archive (CLAUDE.md: nothing new leaves the server without it).
export const ARCHIVE_ON = false;

// Only the page itself: no query string or fragment, which can carry a visitor's details.
export function archiveAddress(url: string) {
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  return u.toString();
}

const SNAPSHOT = /\/web\/\d{14}\//;

// Where the Archive put the copy: the address it sends us to, or the one it names.
export function snapshotOf(res: { url: string; headers: { get(name: string): string | null } }) {
  if (SNAPSHOT.test(res.url)) return res.url;
  const named = res.headers.get("content-location");
  if (named && SNAPSHOT.test(named)) return new URL(named, "https://web.archive.org").toString();
  return null;
}

// Asked only for a page we fetched ourselves, after its robots.txt and reservation checks passed: never pasted text,
// which would be another way to a page that may have said no. One copy per text: reading the same text again asks for
// none. A failure is only logged, and never touches the reading.
export async function keepArchiveCopy(
  db: ReturnType<typeof serverClient>,
  documentId: string,
  url: string,
  hash: string,
  get: typeof fetch = fetch,
  on = ARCHIVE_ON,
) {
  if (!on) return;
  try {
    const { data } = await db.from("documents").select("archived_hash").eq("id", documentId).maybeSingle();
    if (data?.archived_hash === hash) return;
    const res = await get(`https://web.archive.org/save/${archiveAddress(url)}`, {
      headers: { "user-agent": AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(60_000),
    });
    const snapshot = res.ok ? snapshotOf(res) : null;
    if (!snapshot) {
      console.error("archive copy failed", url, res.status);
      return;
    }
    const { error } = await db
      .from("documents")
      .update({ archive_url: snapshot, archived_at: new Date().toISOString(), archived_hash: hash })
      .eq("id", documentId);
    if (error) console.error("archive copy not kept", error.message);
  } catch (e) {
    console.error("archive copy failed", url, e);
  }
}
