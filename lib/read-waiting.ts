import { runReading } from "./run-reading";
import { addToWaiting, takeWaiting, WAITING_AT_ONCE } from "./wait-list";
import { serverClient } from "./supabase/server";

// Reads the oldest waiting readings, three at a time, as catch-up does (the PO, 26 Dec 2026). A reading that meets the
// spending limit again goes back on the list by itself (lib/run-reading.ts); then the rest go back too, without
// calling the AI. Returns how many were read and how many still wait from this batch.
export async function readWaiting(limit = WAITING_AT_ONCE): Promise<{ read: number; back: number }> {
  const db = serverClient();
  const jobs = await takeWaiting(db, limit);
  if (!jobs.length) return { read: 0, back: 0 };
  await db.from("documents").update({ status: "reading", error: null }).in("id", jobs.map((j) => j.document_id));
  let read = 0;
  for (let i = 0; i < jobs.length; i += 3) {
    const group = jobs.slice(i, i + 3);
    await Promise.all(group.map((j) => runReading(j.document_id, j.url, j.body ?? undefined, { ...j.opts, draining: true })));
    const { data: again } = await db.from("reading_queue").select("document_id").in("document_id", group.map((j) => j.document_id));
    const stillWaiting = again?.length ?? 0;
    read += group.length - stillWaiting;
    if (stillWaiting) {
      const rest = jobs.slice(i + 3);
      for (const r of rest) await addToWaiting(db, r.document_id, r.body, r.opts);
      return { read, back: stillWaiting + rest.length };
    }
  }
  return { read, back: 0 };
}
