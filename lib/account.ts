import { ACCOUNT_PAGE } from "./copy";
import { busyNow } from "./busy";
import { isHidden } from "./industries";
import { isShownSub, type SubRow } from "./sub-shown";

// How many documents "What you added" shows before "Show all".
export const ADDED_SHOWN = 10;

export type Added = {
  id: string;
  slug: string;
  company: string;
  title: string | null;
  doc_type: string | null;
  status: string;
  industry: string | null;
  held_from: string | null;
  kind: string | null;
  kind_by: string | null;
  awaiting_check: boolean;
  site_refused: boolean | null;
  same_as: string | null;
  reading_started_at: string | null;
  created_at: string;
};

// The columns "What you added" reads.
export const ADDED_COLUMNS =
  "id, slug, company, title, doc_type, status, industry, held_from, kind, kind_by, awaiting_check, site_refused, same_as, reading_started_at, created_at";

// Held by the system, and not shown on a page of its own: it will not publish, so it is not waiting (the PO, 22 Dec 2026).
const heldUnseen = (d: Added, adult: boolean) => d.status === "done" && isHidden(d.industry) && !isShownSub(d as SubRow, adult);

// Where a document a person added stands, in their words, and whether its page is worth opening. Every page is, for
// the person who added it (the PO, 27 Dec 2026): one being read updates itself, a failed one says why, and one held
// or waiting for a check shows them its reading, live for them alone.
export function addedState(d: Added, adult = false): { words: string; link: boolean; paste: boolean } {
  const s = ACCOUNT_PAGE.states;
  if (d.same_as) return { words: s.repeat, link: true, paste: false };
  if (busyNow(d) || d.status === "reading" || d.status === "queued") return { words: s.reading, link: true, paste: false };
  if (d.status === "failed") return { words: s.failed, link: true, paste: true };
  if (heldUnseen(d, adult)) return { words: s.held, link: true, paste: false };
  if (d.awaiting_check) return { words: s.waiting, link: true, paste: false };
  return { words: s.read, link: true, paste: false };
}

// The industry to show beside it, once read. A held one shown on its own page keeps the industry it came from.
export function addedIndustry(d: Added): string | null {
  if (d.status !== "done" || d.same_as) return null;
  if (isHidden(d.industry)) return d.held_from && !isHidden(d.held_from) ? d.held_from.trim() : null;
  return d.industry?.trim() || null;
}

// The day it was added, in Singapore, as a full British date.
export const addedOn = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Singapore" });
