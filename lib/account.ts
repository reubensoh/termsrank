import { ACCOUNT_PAGE } from "./copy";
import { busyNow } from "./busy";

// How many documents "What you added" shows before "Show all".
export const ADDED_SHOWN = 10;

export type Added = {
  id: string;
  slug: string;
  company: string;
  doc_type: string | null;
  status: string;
  awaiting_check: boolean;
  same_as: string | null;
  reading_started_at: string | null;
};

// Where a document a person added stands, in their words, and whether its page is worth opening.
export function addedState(d: Added): { words: string; link: boolean; paste: boolean } {
  const s = ACCOUNT_PAGE.states;
  if (d.same_as) return { words: s.repeat, link: true, paste: false };
  if (busyNow(d) || d.status === "reading" || d.status === "queued") return { words: s.reading, link: false, paste: false };
  if (d.status === "failed") return { words: s.failed, link: false, paste: true };
  if (d.awaiting_check) return { words: s.waiting, link: false, paste: false };
  return { words: s.read, link: true, paste: false };
}

