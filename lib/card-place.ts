import { placeOn, rankedLine } from "./copy";
import { isUpcoming, longDate } from "./dates";
import { leagueFrom, leagueOf, ordinal, queryLeague } from "./league";
import { placesDay } from "./places";
import type { DocType } from "./questions";
import { publicClient } from "./supabase/server";

// A document's place for its share card (the PO, 28 Dec 2026), as a signed-out visitor sees it today, with the day it
// was true: a shared picture is kept long after a place moves (legal). None for a document not yet in force or replaced.
// An unranked extra document has no card of its own at all (shareOf).
export async function cardPlace(doc: { id: string; doc_type: string; service_kind?: string | null; effective_on?: string | null }, replaced: boolean, now = new Date()) {
  if (replaced || isUpcoming(doc)) return null;
  const { data } = await queryLeague(publicClient());
  const key = leagueOf({ service_kind: doc.service_kind ?? null, doc_type: doc.doc_type as DocType });
  const table = leagueFrom(data ?? [], false).leagues[key];
  const at = table.rows.find((d) => d.id === doc.id)?.rank;
  if (!at) return null;
  const day = placesDay(now);
  return { line: `${rankedLine(ordinal(at), table.rows.length, key)} ${placeOn(longDate(day))}`, key: `p${at}of${table.rows.length}-${day}` };
}
