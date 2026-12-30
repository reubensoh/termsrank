import { ADMIN_HELD_WHY } from "./copy";
import { nameForLink } from "./sites";

// Why a link waits for an admin (the PO, 29 Dec 2026), worked out from what the reading saved, by the same tests
// lib/run-reading.ts runs: a site nobody has published whose name isn't the site's own address, a site published under
// other names (30 Dec 2026), or a page the site doesn't link to from its home or legal pages (a new link, or a page
// that changed and lost its link).
export type HeldWhy = "name" | "other" | "link";
type Doc = { url: string; company: string; status: string; awaiting_check: boolean; read_at?: string | null };

export function heldWhy(d: Doc, docs: Doc[]): { why: HeldWhy; names: string[] } {
  const published = docs.filter((o) => o !== d && o.status === "done" && !o.awaiting_check);
  const named = nameForLink(d.company, d.url, published);
  return { why: named.held ?? "link", names: named.names };
}

// The note beside the Publish button.
export function heldLine(d: Doc, docs: Doc[]): string {
  const { why, names } = heldWhy(d, docs);
  return why === "other" ? ADMIN_HELD_WHY.other(names.join(", ")) : ADMIN_HELD_WHY[why];
}
