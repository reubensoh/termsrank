import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// The repeat check (the PO, 21 Dec 2026): the same document is never read, or paid for, twice. Two addresses are the
// same when they differ only in "www.", a closing slash, the order of their parameters, tracking parameters or a
// #part. And two pages are the same document when their text is the same, whatever their addresses.

// Parameters that only say where a click came from. They never change the page.
const TRACKING = /^(utm_.+|gclid|gbraid|wbraid|fbclid|msclkid|mc_cid|mc_eid|igshid|_ga|_gl|ref_src|yclid|dclid|twclid|li_fat_id)$/i;

// The address without what never changes the page: tracking parameters and the #part. Kept as the stored address.
export function cleanAddress(url: string) {
  const u = new URL(url);
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  return u.toString();
}

// What two addresses of the same page have in common. The path keeps its case, since some sites need it.
export function addressKey(url: string) {
  const u = new URL(cleanAddress(url));
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.replace(/\/+$/, "") || "/";
  u.searchParams.sort();
  const query = u.searchParams.toString();
  return `${host}${path}${query ? `?${query}` : ""}`;
}

// The fingerprint of a text, as the database works it out for texts saved before (the migration's backfill).
export const textHash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

type Found = { id: string; slug: string };

// The document we hold at the same address as this one, if any: the one a repeat points to, never the repeat itself.
export async function findByAddress(db: SupabaseClient, url: string, except?: string): Promise<Found | null> {
  const key = addressKey(url);
  const host = key.split("/")[0];
  const { data } = await db.from("documents").select("id, slug, url, same_as").ilike("url", `%${host}%`).limit(500);
  const match = (data ?? []).find((d) => d.id !== except && addressKey(d.url) === key);
  if (!match) return null;
  if (!match.same_as) return { id: match.id, slug: match.slug };
  const { data: first } = await db.from("documents").select("id, slug").eq("id", match.same_as).maybeSingle();
  return first ?? null;
}

// A document we hold with exactly this text, other than this one. Repeats are never matched: they hold no text.
export async function findSameText(db: SupabaseClient, hash: string, except: string): Promise<Found | null> {
  const { data } = await db.from("documents").select("id, slug").eq("text_hash", hash).neq("id", except).is("same_as", null).limit(1);
  return data?.[0] ?? null;
}
