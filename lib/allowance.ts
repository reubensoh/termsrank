import type { SupabaseClient } from "@supabase/supabase-js";
import { type Credit, readingsLeft } from "./credits";
import { memberKey } from "./member-key";
import { FREE_READINGS } from "./questions";

type Viewer = { id: string; isAdmin: boolean; email?: string };

// The readings that count as used, the way the database counts when a link is added: every reading but one that
// failed before the AI answered.
const USED = "status.neq.failed,ai_used.is.true";

// A person's links: those of this account, and those added under the same email by an account since deleted (the
// PO, 27 Dec 2026). As add_document counts them.
const mine = (viewer: Viewer) => {
  const key = viewer.email ? memberKey(viewer.email) : null;
  return key ? `created_by.eq.${viewer.id},member_key.eq.${key}` : `created_by.eq.${viewer.id}`;
};

// One person's free readings: what an admin set for them, or everyone's three. Admins have no limit.
export async function freeReadingsOf(db: SupabaseClient, viewer: Viewer) {
  if (viewer.isAdmin) return null;
  const { data } = await db.from("allowances").select("free_readings").eq("user_id", viewer.id).maybeSingle();
  return typeof data?.free_readings === "number" ? data.free_readings : FREE_READINGS;
}

// A refunded credit ends when it was refunded, if that is sooner than its own end.
export const endsAt = (expires: string | null, revoked: string | null) =>
  revoked === null ? expires : expires === null || Date.parse(revoked) < Date.parse(expires) ? revoked : expires;

// Readings a person has beyond their free ones (a pack, a supporter's year, a paste reward). None until payments exist.
async function creditsOf(db: SupabaseClient, viewer: Viewer): Promise<Credit[]> {
  const { data } = await db.from("reading_credits").select("amount, expires_at, revoked_at, created_at").eq("user_id", viewer.id);
  return Array.isArray(data) ? data.map((c) => ({ amount: c.amount, expiresAt: endsAt(c.expires_at, c.revoked_at), createdAt: c.created_at })) : [];
}

// With credits, the order and dates of the readings used decide which grant each one took (lib/credits.ts).
async function usedAt(db: SupabaseClient, viewer: Viewer): Promise<string[]> {
  const { data } = await db.from("documents").select("created_at").or(mine(viewer)).or(USED);
  return Array.isArray(data) ? data.map((d) => d.created_at) : [];
}

// How many readings this person has left. None for admins, who have no limit.
export async function freeReadingsLeft(db: SupabaseClient, viewer: Viewer) {
  if (viewer.isAdmin) return null;
  // All asked at once.
  const [limit, credits, { count }] = await Promise.all([
    freeReadingsOf(db, viewer),
    creditsOf(db, viewer),
    db.from("documents").select("id", { count: "exact", head: true }).or(mine(viewer)).or(USED),
  ]);
  if (limit === null) return null;
  // Without credits, as before: the free readings less those used.
  if (credits.length === 0) return Math.max(0, limit - (count ?? 0));
  return readingsLeft(limit, credits, await usedAt(db, viewer));
}

// The limit the database checks when a link or a paste is added: readings used so far plus readings left. The
// database counts under a lock, so two requests at once cannot pass it. Without credits it is the free readings, as
// before. Null for admins.
export async function readingsLimit(db: SupabaseClient, viewer: Viewer) {
  if (viewer.isAdmin) return null;
  const [limit, credits] = await Promise.all([freeReadingsOf(db, viewer), creditsOf(db, viewer)]);
  if (limit === null) return null;
  if (credits.length === 0) return limit;
  const used = await usedAt(db, viewer);
  return used.length + readingsLeft(limit, credits, used);
}
