import { APIError } from "@anthropic-ai/sdk";
import type { serverClient } from "./supabase/server";

// The wait list for readings (the PO, 26 Dec 2026). When the AI provider's spending limit is reached, a reading waits
// instead of failing, and new readings join the list without calling the AI, until an admin or the nightly job reads
// the waiting ones. Table: reading_queue (supabase/migrations/20261226120000_reading_queue.sql), server only.

type Db = ReturnType<typeof serverClient>;
export type WaitOpts = { named?: boolean; awaiting?: boolean; followed?: boolean };

// Kept in the document's error field while it waits, so its page can tell waiting from a reading about to start
// (a new link is "queued" for a moment too). Never shown as it is.
export const WAITING_MARK = "Waiting for the spending limit to reset.";
export const isWaiting = (d: { status: string; error: string | null }) => d.status === "queued" && d.error === WAITING_MARK;

// How many waiting readings one press, or one night, reads. Each is a full reading (two or three calls).
export const WAITING_AT_ONCE = 6;

// The provider says no more spending: a billing error, or a message about the usage limit or the credit balance.
// A rate limit or an overloaded service is not this: the SDK retries those, and a reading that still fails says so.
export function spendLimitReached(e: unknown): boolean {
  if (!(e instanceof APIError)) return false;
  const body = (e.error ?? {}) as { error?: { type?: string; message?: string } };
  const type = body.error?.type ?? "";
  const message = `${body.error?.message ?? ""} ${e.message ?? ""}`;
  return e.status === 402 || type === "billing_error" || /usage limit|spend(ing)? limit|credit balance/i.test(message);
}

// Whether any reading is waiting. Fails open: if the list cannot be read (say, before its table exists), readings go
// ahead as before.
export async function anyWaiting(db: Db): Promise<boolean> {
  const { count, error } = await db.from("reading_queue").select("document_id", { count: "exact", head: true });
  return !error && (count ?? 0) > 0;
}

export async function waitingCount(db: Db): Promise<number> {
  const { count, error } = await db.from("reading_queue").select("document_id", { count: "exact", head: true });
  return error ? 0 : (count ?? 0);
}

// Puts a document on the list, with its pasted text if any, and shows it as waiting. False if it could not be listed,
// so the caller fails the reading as before rather than leave it waiting for nothing.
export async function addToWaiting(db: Db, documentId: string, body: string | null, opts: WaitOpts): Promise<boolean> {
  const { error } = await db
    .from("reading_queue")
    .upsert({ document_id: documentId, body, opts: { named: !!opts.named, awaiting: !!opts.awaiting, followed: !!opts.followed } }, { onConflict: "document_id" });
  if (error) {
    console.error("wait list failed", documentId, error);
    return false;
  }
  await db.from("documents").update({ status: "queued", error: WAITING_MARK }).eq("id", documentId);
  return true;
}

export type Waiting = { document_id: string; body: string | null; opts: WaitOpts; url: string };

// The oldest waiting readings, taken off the list to be read now. A reading that meets the limit again goes back on.
export async function takeWaiting(db: Db, limit = WAITING_AT_ONCE): Promise<Waiting[]> {
  const { data, error } = await db.from("reading_queue").select("document_id, body, opts, created_at").order("created_at").limit(limit);
  if (error || !data?.length) return [];
  const ids = data.map((r) => r.document_id as string);
  const { data: docs } = await db.from("documents").select("id, url").in("id", ids);
  const urlOf = new Map((docs ?? []).map((d) => [d.id as string, d.url as string]));
  await db.from("reading_queue").delete().in("document_id", ids);
  return data
    .filter((r) => urlOf.has(r.document_id as string))
    .map((r) => ({ document_id: r.document_id as string, body: (r.body as string | null) ?? null, opts: (r.opts ?? {}) as WaitOpts, url: urlOf.get(r.document_id as string)! }));
}
