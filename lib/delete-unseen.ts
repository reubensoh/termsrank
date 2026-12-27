import type { SupabaseClient } from "@supabase/supabase-js";
import { memberKey } from "./member-key";

// Deleting an account deletes the readings only its owner could see (register item 3; the PO, 28 Dec 2026). What the
// public can see at that moment stays: published documents, and sites that refused our reader. The SQL is in
// supabase/migrations/20261228050000_delete_with_account.sql; it keeps each used reading's scrambled email and date,
// so free readings never restart with a new account.

// Before the account goes. A failure stops the deletion, so nothing is left behind unseen with no owner.
// With no key (the secret missing), it refuses: the used readings could not be kept.
export async function deleteUnseen(db: SupabaseClient, viewer: { id: string; email: string }, secret = process.env.MEMBER_KEY_SECRET) {
  const key = memberKey(viewer.email, secret);
  if (!key) throw new Error("No member key");
  const { data, error } = await db.rpc("delete_unseen", { p_owner: viewer.id, p_key: key });
  if (error) throw new Error(`Delete unseen failed: ${error.message}`);
  return (data as number | null) ?? 0;
}

// Once a night: documents left unseen by accounts deleted before this step. A document whose reading was spent by a
// member who still has an account stays. Without the secret no key can be made, so nothing runs.
export async function deleteOrphans(db: SupabaseClient, secret = process.env.MEMBER_KEY_SECRET) {
  if (!memberKey("a@b.c", secret)) return null;
  const keys: string[] = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Members failed: ${error.message}`);
    for (const u of data.users) {
      const k = u.email ? memberKey(u.email, secret) : null;
      if (k) keys.push(k);
    }
    if (data.users.length < 1000) break;
  }
  // A safety stop: with no members listed, every unseen document would look orphaned.
  if (!keys.length) return null;
  const { data, error } = await db.rpc("delete_orphans", { p_live_keys: keys });
  if (error) throw new Error(`Delete orphans failed: ${error.message}`);
  return (data as number | null) ?? 0;
}
