import type { SupabaseClient } from "@supabase/supabase-js";
import { FREE_READINGS } from "./questions";

// One person's free readings: what an admin set for them, or everyone's three. Admins have no limit.
export async function freeReadingsOf(db: SupabaseClient, viewer: { id: string; isAdmin: boolean }) {
  if (viewer.isAdmin) return null;
  const { data } = await db.from("allowances").select("free_readings").eq("user_id", viewer.id).maybeSingle();
  return typeof data?.free_readings === "number" ? data.free_readings : FREE_READINGS;
}
