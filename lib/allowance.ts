import type { SupabaseClient } from "@supabase/supabase-js";
import { FREE_READINGS } from "./questions";

// One person's free readings: what an admin set for them, or everyone's three. Admins have no limit.
export async function freeReadingsOf(db: SupabaseClient, viewer: { id: string; isAdmin: boolean }) {
  if (viewer.isAdmin) return null;
  const { data } = await db.from("allowances").select("free_readings").eq("user_id", viewer.id).maybeSingle();
  return typeof data?.free_readings === "number" ? data.free_readings : FREE_READINGS;
}

// How many free readings this person has left, counted the way the database counts when a link is added: a
// reading counts unless it failed before the AI answered. None for admins, who have no limit.
export async function freeReadingsLeft(db: SupabaseClient, viewer: { id: string; isAdmin: boolean }) {
  if (viewer.isAdmin) return null;
  // Both asked at once.
  const [limit, { count }] = await Promise.all([
    freeReadingsOf(db, viewer),
    db.from("documents").select("id", { count: "exact", head: true }).eq("created_by", viewer.id).or("status.neq.failed,ai_used.is.true"),
  ]);
  if (limit === null) return null;
  return Math.max(0, limit - (count ?? 0));
}
