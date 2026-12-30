import { serverClient } from "./supabase/server";
import { isWaiting } from "./wait-list";

// The corner box (the PO, 29 Dec 2026): a member's own reading, shown on every other page while it runs, so they can
// carry on browsing. Worked out on the server from who added the link; nothing is kept in the browser. Only links the
// signed-in member added, checked here every time.
export type BoxState = "reading" | "ready" | "check" | "failed" | "queue";
export type BoxItem = { state: BoxState; slug: string; address: string };
// Every link with something to say, newest first. The box stacks up to three of them (the PO, 30 Dec 2026).
export type Box = { items: BoxItem[] } | null;

export type MineRow = {
  slug: string;
  url: string;
  status: string;
  error: string | null;
  created_at: string;
  read_at: string | null;
  awaiting_check: boolean | null;
};

const MIN = 60_000;
export const READING_WINDOW = 60 * MIN; // a link added longer ago than this is a run that died, or old news
export const READY_FOR = 10 * MIN; // "ready" shows this long after the reading finishes
export const FAILED_FOR = 30 * MIN; // "couldn't read" shows this long after the link was added
export const QUEUE_DAYS = 3; // a link in the queue shows this many days after it was added

// Times count from when the member added the link. An admin's re-read of it later, which keeps the member's id, is
// not news to them, so "ready" and "not published yet" need a link added within the hour.
export function stateOf(d: MineRow, now: number): BoxState | null {
  const age = now - Date.parse(d.created_at);
  if (isWaiting(d)) return age < QUEUE_DAYS * 24 * 60 * MIN ? "queue" : null;
  if (d.status === "reading" || d.status === "queued") return age < READING_WINDOW ? "reading" : null;
  if (d.status === "failed") return age < FAILED_FOR ? "failed" : null;
  // Read within ten minutes. A reading that waits for our check isn't on show yet, so it says so, not "ready".
  if (d.status === "done" && age < READING_WINDOW && !!d.read_at && now - Date.parse(d.read_at) < READY_FOR) return d.awaiting_check ? "check" : "ready";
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

// Every link with something to say, newest first. The page decides how many to show and which it is already on.
export function boxFrom(rows: MineRow[], now = Date.now()): Box {
  const items = [...rows]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((d) => ({ d, state: stateOf(d, now) }))
    .filter((x): x is { d: MineRow; state: BoxState } => x.state !== null)
    .map(({ d, state }) => ({ state, slug: d.slug, address: hostOf(d.url) }));
  return items.length ? { items } : null;
}

export const MINE_COLUMNS = "slug, url, status, error, created_at, read_at, awaiting_check";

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
