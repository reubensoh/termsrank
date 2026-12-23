import type { SupabaseClient } from "@supabase/supabase-js";

// An email's stop link carries the person's stop token. Anything that is not a token is refused before it reaches the
// database.
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isToken = (t: unknown): t is string => typeof t === "string" && TOKEN.test(t);

// Whether the token belongs to someone who still gets these emails.
export async function tokenWorks(db: SupabaseClient, t: unknown): Promise<boolean> {
  if (!isToken(t)) return false;
  const { data } = await db.from("reading_emails").select("user_id").eq("stop_token", t).maybeSingle();
  return !!data;
}

// Stops the emails for the token's owner. True when a row was removed.
export async function stopByToken(db: SupabaseClient, t: unknown): Promise<boolean> {
  if (!isToken(t)) return false;
  const { data, error } = await db.from("reading_emails").delete().eq("stop_token", t).select("user_id");
  return !error && !!data?.length;
}
