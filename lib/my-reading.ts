import { serverClient } from "./supabase/server";
import { isWaiting } from "./wait-list";

// The corner box (the PO, 29 Dec 2026): a member's own reading, shown on every other page while it runs, so they can
// carry on browsing. Worked out on the server from who added the link; nothing is kept in the browser. Only links the
// signed-in member added, checked here every time.
export type BoxState = "reading" | "ready" | "check" | "failed" | "queue";
export type Box = { state: BoxState; slug: string; address: string; more: number } | null;

export type MineRow = {
  slug: string;
  url: string;
  status: string;
  error: string | null;
  created_at: string;
  read_at: string | null;
  reading_started_at: string | null;
  awaiting_check: boolean | null;
};

const MIN = 60_000;
export const READING_WINDOW = 60 * MIN; // a reading started longer ago than this is a run that died
export const READY_FOR = 10 * MIN; // "ready" shows this long after the reading finishes
export const FAILED_FOR = 30 * MIN; // "couldn't read" shows this long after the reading started
export const QUEUE_DAYS = 3; // a link in the queue shows this many days after it was added

// Times count from the last start, so a paste on a failed link, or a queued link read later, shows like a new one.
export function stateOf(d: MineRow, now: number): BoxState | null {
  const since = (t: string | null) => (t ? now - Date.parse(t) : Infinity);
  const started = Math.min(since(d.created_at), since(d.reading_started_at));
  if (isWaiting(d)) return since(d.created_at) < QUEUE_DAYS * 24 * 60 * MIN ? "queue" : null;
  if (d.status === "reading" || d.status === "queued") return started < READING_WINDOW ? "reading" : null;
  if (d.status === "failed") return started < FAILED_FOR ? "failed" : null;
  // Read within ten minutes. A reading that waits for our check isn't on show yet, so it says so, not "ready".
  if (d.status === "done" && since(d.read_at) < READY_FOR) return d.awaiting_check ? "check" : "ready";
  return null;
}

// The address as the reading page shows it, without www: "legal.epicgames.com".
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

// The newest link with something to say; "more" counts the member's other readings still running.
export function boxFrom(rows: MineRow[], now = Date.now()): Box {
  const live = [...rows]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((d) => ({ d, state: stateOf(d, now) }))
    .filter((x): x is { d: MineRow; state: BoxState } => x.state !== null);
  const first = live[0];
  if (!first) return null;
  return {
    state: first.state,
    slug: first.d.slug,
    address: hostOf(first.d.url),
    more: live.slice(1).filter((x) => x.state === "reading").length,
  };
}

export const MINE_COLUMNS = "slug, url, status, error, created_at, read_at, reading_started_at, awaiting_check";

// Read with the server key, filtered to the member's own id, which comes from their verified session, never from the
// browser. A failure shows no box.
export async function myReading(
  userId: string,
  db: Pick<ReturnType<typeof serverClient>, "from"> = serverClient(),
  now = Date.now(),
): Promise<Box> {
  const since = new Date(now - QUEUE_DAYS * 24 * 60 * MIN).toISOString();
  const { data, error } = await db
    .from("documents")
    .select(MINE_COLUMNS)
    .eq("created_by", userId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return null;
  return boxFrom((data ?? []) as MineRow[], now);
}
