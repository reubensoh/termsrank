import { AFTER_LINK, FIND_TERMS } from "./copy";
import { TDM_REFUSAL } from "./fetch-doc";

const R = AFTER_LINK.failed.reasons;

// What went wrong is kept on the link as the reader's own plain message (shown as it is to admins). A person sees the
// signed words for it instead, old links included, so nothing stored needs to change (the PO, 27 Dec 2026). A message
// with no match here is shown as it is.
const BY_MESSAGE: Record<string, { lines: readonly string[]; paste?: true }> = {
  "That is not a full web address.": { lines: R.notFull },
  "We only read https addresses.": { lines: R.notHttps },
  "We cannot read that address.": { lines: R.cannot },
  "Too many redirects.": { lines: R.redirects },
  "This site asks robots not to read that page.": { lines: R.robots, paste: true },
  [TDM_REFUSAL]: { lines: R.reserved },
  "The page did not answer in time.": { lines: R.timeout },
  "We could not open that page.": { lines: R.wontOpen },
  "The site refused our reader.": { lines: R.refused, paste: true },
  "That address is not a web page we can read.": { lines: R.notPage },
  [FIND_TERMS.none]: { lines: R.noTerms },
  "We found too little text on that page.": { lines: R.little },
  "The reading did not finish. Try again later.": { lines: R.stopped },
  // READINGS_OFF in lib/readings-switch.ts, written out so pages that fake that module still load this one
  // (tests/after-link.test.ts keeps the two the same).
  "New readings are switched off right now.": { lines: R.off },
};

// The lines to show for a failed link, and whether "You can paste the text yourself below." may follow them.
export function failureWords(error: string | null | undefined): { lines: readonly string[]; paste: boolean } {
  if (!error) return { lines: [], paste: false };
  const hit = BY_MESSAGE[error];
  return hit ? { lines: hit.lines, paste: !!hit.paste } : { lines: [error], paste: false };
}

// The reasons a site kept us out. Where the paste box follows, its opener already says so ("Some sites don't let us
// in, or need a browser."), so these say nothing more (Grace, via the PO, 29 Dec 2026).
const KEPT_OUT: readonly (readonly string[])[] = [R.robots, R.refused, R.wontOpen];

// The reasons whose last line is the next step, not part of what happened.
const STEPS: readonly string[] = [R.noTerms[1], R.little[1], R.stopped[1], R.off[1]];

// A failed link's words as one paragraph (the PO, 29 Dec 2026; the CMO's order): what happened, then the thanks, then
// the next step, so the eye lands on it. Where a paste box follows, the step points to it too.
export function failedParagraph(lines: readonly string[], o: { thanks: boolean; pasteFollows: boolean }) {
  if (o.pasteFollows && KEPT_OUT.includes(lines)) return "";
  const last = lines.length > 1 ? lines[lines.length - 1] : null;
  const step = last && STEPS.includes(last) ? last : null;
  const facts = step ? lines.slice(0, -1) : lines;
  const next = step && o.pasteFollows ? step.replace(/\.$/, `${AFTER_LINK.failed.orPaste}.`) : step;
  return [...facts, ...(o.thanks ? [AFTER_LINK.failed.noCost] : []), ...(next ? [next] : [])].join(" ");
}

// Why a held document is held, in the words a person sees: an add-on (the system held it as not a main document), or
// otherwise a public body's document, which a person sorts.
export const heldAs = (d: { held_from: string | null }) => (d.held_from ? "addOn" : "publicBody");

// Why a signed-in person may not paste text for a failed link, or null when they may. Checked in the order a person
// would want to hear it: the site's own wish first, then ours, then the tries, then whose link it is.
export function pasteClosed(o: { reserves: boolean; neverRead: boolean; tries: number; maxTries: number; mine: boolean; siteRefused: boolean }) {
  if (o.reserves) return AFTER_LINK.paste.reserved;
  if (o.neverRead) return AFTER_LINK.paste.neverRead;
  if (!o.mine && !o.siteRefused) return AFTER_LINK.paste.notYours;
  if (o.tries >= o.maxTries) return AFTER_LINK.paste.usedUp;
  return null;
}
