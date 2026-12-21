import { factsToFind, type FactsRow } from "./find-facts";
import { olderReadings, type OlderRow } from "./older";

// One list of documents to bring up to date, so an admin sees one button. A document read under older instructions is
// read again, which also finds its region and parent. One that needs only its region and parent gets the small call.
export const CATCH_UP_AT_ONCE = 6;

export type CatchUpRow = OlderRow & FactsRow;
export type CatchUpJob<T> = { doc: T; kind: "read" | "facts" };

export function catchUpList<T extends CatchUpRow>(docs: T[], version: string): CatchUpJob<T>[] {
  const older = olderReadings(docs, version);
  const reading = new Set(older.map((d) => d.id));
  const facts = factsToFind(docs).filter((d) => !reading.has(d.id));
  return [...older.map((doc) => ({ doc, kind: "read" as const })), ...facts.map((doc) => ({ doc, kind: "facts" as const }))];
}
