import { leagueFrom, queryLeague, type League, type LeagueKey, type Scored } from "./league";
import { publicClient, serverClient } from "./supabase/server";
import { firstDay } from "./trending";

// The places of the day (the PO, 23 Dec 2026): each ranked document's place in its league, kept once a day by the
// nightly job, so a move in place can be shown later. A day that is missed cannot be filled in afterwards.
// Two sets are kept: "all", as an admin or a signed-in member who ticked 18 or over sees them, Gambling and Adult
// included; and "public", as someone signed out sees them. A public post quotes the public places only.

export type SeenBy = "public" | "all";
// version: the instructions that made the reading behind the score (24 Dec 2026), so a change of method is never read as
// documents moving.
export type PlaceRow = { seen_by: SeenBy; document_id: string; league: LeagueKey; place: number; shared: boolean; score: number; version: string | null };

// One row per ranked document. A document that is not ranked has no place and no row.
export function placesOf(leagues: Record<LeagueKey, League<Scored & { prompt_version?: string | null }>>, seenBy: SeenBy): PlaceRow[] {
  return Object.values(leagues).flatMap((l) =>
    l.rows.map((d) => ({
      seen_by: seenBy,
      document_id: d.id,
      league: l.key,
      place: d.rank,
      shared: d.shared,
      score: d.score.value,
      version: d.prompt_version ?? null,
    })),
  );
}

// Today in Singapore time, as the view counts store days.
export const placesDay = (now: Date) => firstDay(now, 1);

export async function recordPlaces(now = new Date()) {
  // Signed out, the database itself leaves out Gambling and Adult. The server key sees them, and the same filters as
  // the tables then leave out anything held or waiting for a check, as they do for an admin.
  const [signedOut, everyone] = await Promise.all([queryLeague(publicClient()), queryLeague(serverClient())]);
  const error = signedOut.error ?? everyone.error;
  if (error) throw new Error(`Places failed: ${error.message}`);
  const open = placesOf(leagueFrom(signedOut.data ?? [], false).leagues, "public");
  const all = placesOf(leagueFrom(everyone.data ?? [], true).leagues, "all");
  // The day's rows are replaced in one statement, so a second run on the same day leaves one set of each.
  const { error: saveError } = await serverClient().rpc("record_places", { p_day: placesDay(now), p_rows: [...open, ...all] });
  if (saveError) throw new Error(`Places not saved: ${saveError.message}`);
  return { public: open.length, all: all.length };
}
