import type { SupabaseClient } from "@supabase/supabase-js";
import { type Credit, readingsLeft } from "./credits";
import { memberKey } from "./member-key";
import { FREE_READINGS, SITE_DAILY } from "./questions";

type Viewer = { id: string; isAdmin: boolean; email?: string };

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

// When each reading this person used was added: every reading but one that failed before the AI answered, from this
// account and from any account since deleted under the same email (the PO, 27 Dec 2026). Counted in the database, as
// add_document counts, so the email's key travels in the request's body, never in its address.
async function usedAt(db: SupabaseClient, viewer: Viewer): Promise<string[]> {
  const { data } = await db.rpc("member_used", { p_viewer: viewer.id, p_key: viewer.email ? memberKey(viewer.email) : null });
  return Array.isArray(data) ? data.map((d) => String(d)) : [];
}

// How many readings this person has left. None for admins, who have no limit.
export async function freeReadingsLeft(db: SupabaseClient, viewer: Viewer) {
  if (viewer.isAdmin) return null;
  // All asked at once.
  const [limit, credits, used] = await Promise.all([freeReadingsOf(db, viewer), creditsOf(db, viewer), usedAt(db, viewer)]);
  if (limit === null) return null;
  // Without credits, as before: the free readings less those used.
  if (credits.length === 0) return Math.max(0, limit - used.length);
  return readingsLeft(limit, credits, used);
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

// Whether one more reading fits, for the person behind a document and for the site today (the security audit: a link to
// a home page read its terms and its privacy policy for the one reading checked when it was added). Counted as
// add_document counts. Admins, and a document no member added, always fit.
export async function roomForOneMore(db: SupabaseClient, owner: { created_by: string | null; member_key: string | null }, siteLimit = SITE_DAILY) {
  if (!owner.created_by && !owner.member_key) return true;
  const { data: admins } = await db.from("admins").select("user_id");
  const adminIds = new Set((admins ?? []).map((a: { user_id: string }) => a.user_id));
  if (owner.created_by && adminIds.has(owner.created_by)) return true;
  const person = { id: owner.created_by ?? "", isAdmin: false };
  const [limit, credits, used] = await Promise.all([
    owner.created_by ? freeReadingsOf(db, person) : FREE_READINGS,
    owner.created_by ? creditsOf(db, person) : Promise.resolve([] as Credit[]),
    db.rpc("member_used", { p_viewer: owner.created_by, p_key: owner.member_key }).then(({ data }) => (Array.isArray(data) ? data.map((d) => String(d)) : [])),
  ]);
  const left = limit === null ? 1 : credits.length === 0 ? limit - used.length : readingsLeft(limit, credits, used);
  if (left <= 0) return false;
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: today } = await db.from("documents").select("created_by, member_key, status, ai_used").gte("created_at", since);
  const counted = (today ?? []).filter(
    (d: { created_by: string | null; member_key: string | null; status: string; ai_used: boolean | null }) =>
      (d.status !== "failed" || d.ai_used) && (d.member_key !== null || (d.created_by !== null && !adminIds.has(d.created_by))),
  ).length;
  // Readings kept after their document went (a deleted account, or a paste tried again) count too, as add_document counts.
  const { count: kept } = await db.from("used_readings").select("member_key", { count: "exact", head: true }).gte("used_at", since);
  return counted + (kept ?? 0) < siteLimit;
}
