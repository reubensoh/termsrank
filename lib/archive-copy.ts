import { after } from "next/server";
import { robotsRule } from "./fetch-doc";
import { siteOf } from "./sites";
import type { serverClient } from "./supabase/server";

// An independent copy of each page we read (the PO, 29 Dec 2026, cleared with conditions the same day): the Internet
// Archive's Wayback Machine saves its own copy, and we keep its address, time and status with that version, privately.
// If a company changes its page and then disputes a reading, the copy corroborates our record. Our text and its
// fingerprint stay the record: a copy can differ (a cookie wall, a region version, a redirect), so we never claim they
// match, and nothing shows on a page.
export const ARCHIVE_ON = true;

// A plain name for the site, with no account and no key.
export const ARCHIVE_AGENT = "TermsRank (+https://termsrank.com/method)";
// The Archive's own readers. A site that keeps either out of a page has set a rule for the Archive, so we don't ask.
export const ARCHIVE_BOTS = ["archive.org_bot", "ia_archiver"];
const SNAPSHOT = /\/web\/\d{14}\//;

// Only a plain public address is sent: no query string (skipped, not stripped: a member's link can carry a token or an
// email there, and a stripped one is another page), no user or password, a standard port, and never a shared host,
// where a page can be someone's own. The fragment never leaves the browser, so it is dropped.
export function archiveAddress(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.search || u.username || u.password || u.port) return null;
  if (siteOf(u.toString()) === null) return null;
  u.hash = "";
  return u.toString();
}

// Where the Archive put the copy: the address it sends us to, or the one it names.
export function snapshotOf(res: { url: string; headers: { get(name: string): string | null } }) {
  if (SNAPSHOT.test(res.url)) return res.url;
  const named = res.headers.get("content-location");
  if (named && SNAPSHOT.test(named)) return new URL(named, "https://web.archive.org").toString();
  return null;
}

// After the reply, never in the way of the reading: inside a request or action, Next runs it once the response is sent.
// Outside one (a script), after() throws, and the job is simply awaited.
export async function inBackground(job: () => Promise<void>, later: typeof after = after) {
  try {
    later(job);
  } catch {
    await job();
  }
}

type Robots = (url: URL, bot: string) => Promise<{ allowed: boolean }>;
const archiveRobots: Robots = (url, bot) => robotsRule(url, undefined, bot);

// Asked after a reading is saved, only for a page we fetched ourselves after its robots.txt and reservation checks
// passed (never pasted text), and only when the reading is bound to be public (not Held, not waiting for our check).
// One copy per text. A short time limit and at most one retry. A failure is recorded and logged, never more.
export async function keepArchiveCopy(
  db: ReturnType<typeof serverClient>,
  documentId: string,
  url: string,
  hash: string,
  opts: { publicBound: boolean; get?: typeof fetch; robots?: Robots; on?: boolean },
) {
  if (!(opts.on ?? ARCHIVE_ON) || !opts.publicBound) return;
  const address = archiveAddress(url);
  if (!address) return;
  try {
    const { data } = await db.from("documents").select("archived_hash").eq("id", documentId).maybeSingle();
    if (data?.archived_hash === hash) return;
    const robots = opts.robots ?? archiveRobots;
    for (const bot of ARCHIVE_BOTS) if (!(await robots(new URL(address), bot)).allowed) return;
    const get = opts.get ?? fetch;
    let snapshot: string | null = null;
    for (let tries = 0; tries < 2 && !snapshot; tries++) {
      try {
        const res = await get(`https://web.archive.org/save/${address}`, {
          headers: { "user-agent": ARCHIVE_AGENT },
          redirect: "follow",
          signal: AbortSignal.timeout(30_000),
        });
        snapshot = res.ok ? snapshotOf(res) : null;
        // Only the status code and the address we sent (a public company page): no headers, no body.
        if (!snapshot) console.error("archive copy refused", address, res.status);
      } catch (e) {
        console.error("archive copy failed", address, e);
      }
    }
    const now = new Date().toISOString();
    const row = snapshot ? { archive_url: snapshot, archived_at: now, archived_hash: hash, archive_status: "saved" } : { archived_at: now, archive_status: "failed" };
    const { error } = await db.from("documents").update(row).eq("id", documentId);
    if (error) console.error("archive copy not kept", error.message);
  } catch (e) {
    console.error("archive copy failed", url, e);
  }
}
