import { leagueFrom, queryLeague, type League, type LeagueKey, type Scored } from "./league";
import { publicClient, serverClient } from "./supabase/server";
import { firstDay } from "./trending";

// The places of the day (the PO, 23 Dec 2026): each ranked document's place in its league, kept once a day by the
// nightly job, so a move in place can be shown later. A day that is missed cannot be filled in afterwards.
// Places are kept as someone signed out sees them, so Gambling, Adult and anything held never enter the record.

export type PlaceRow = { document_id: string; league: LeagueKey; place: number; shared: boolean; score: number };

// One row per ranked document. A document that is not ranked has no place and no row.
export function placesOf(leagues: Record<LeagueKey, League<Scored>>): PlaceRow[] {
  return Object.values(leagues).flatMap((l) =>
    l.rows.map((d) => ({ document_id: d.id, league: l.key, place: d.rank, shared: d.shared, score: d.score.value })),
  );
}

// Today in Singapore time, as the view counts store days.
export const placesDay = (now: Date) => firstDay(now, 1);

export async function recordPlaces(now = new Date()) {
  const { data, error } = await queryLeague(publicClient());
  if (error) throw new Error(`Places failed: ${error.message}`);
  const rows = placesOf(leagueFrom(data ?? [], false).leagues);
  // The day's rows are replaced in one statement, so a second run on the same day leaves one set.
  const { error: saveError } = await serverClient().rpc("record_places", { p_day: placesDay(now), p_rows: rows });
  if (saveError) throw new Error(`Places not saved: ${saveError.message}`);
  return rows.length;
}
