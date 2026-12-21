import { serverClient } from "./supabase/server";

// Most read this week (the PO, 22 Dec 2026): the documents people opened most in the last seven days, Singapore time,
// from the counts in document_views. A count never includes an admin, a robot or a prefetch (lib/views.ts). A document
// needs a few views to be listed, so one person cannot put it there alone.
export const TRENDING_DAYS = 7;
export const TRENDING_MIN = 5;
export const TRENDING_SHOWN = 5;

export type Viewed = { id: string; views: number };

// Each document's views added up, the most first. Equal counts keep the order of the ids, so the list is stable.
export function topViewed(rows: { document_id: string; views: number }[], min = TRENDING_MIN): Viewed[] {
  const sums = new Map<string, number>();
  for (const r of rows) sums.set(r.document_id, (sums.get(r.document_id) ?? 0) + r.views);
  return [...sums.entries()]
    .filter(([, views]) => views >= min)
    .map(([id, views]) => ({ id, views }))
    .sort((a, b) => b.views - a.views || a.id.localeCompare(b.id));
}

// The first day counted, as the view counts store days: in Singapore time.
export function firstDay(now: Date, days = TRENDING_DAYS) {
  const singapore = new Date(now.getTime() + 8 * 3_600_000);
  singapore.setUTCDate(singapore.getUTCDate() - (days - 1));
  return singapore.toISOString().slice(0, 10);
}

export async function trending(now = new Date()): Promise<Viewed[]> {
  const { data, error } = await serverClient().from("document_views").select("document_id, views").gte("day", firstDay(now));
  if (error) throw new Error(`Views failed: ${error.message}`);
  return topViewed(data ?? []);
}
