import { knownName, nameFitsSite } from "./sites";

// Why a link waits for an admin (the PO, 29 Dec 2026), worked out from what the reading saved, by the same tests
// lib/run-reading.ts runs: a site nobody has published whose name isn't the site's own address, or a page the site
// doesn't link to from its home or legal pages (a new link, or a page that changed and lost its link).
export type HeldWhy = "name" | "link";
type Doc = { url: string; company: string; status: string; awaiting_check: boolean; read_at?: string | null };

export function heldWhy(d: Doc, docs: Doc[]): HeldWhy {
  const published = docs.filter((o) => o.status === "done" && !o.awaiting_check);
  return !knownName(d.url, published) && !nameFitsSite(d.company, d.url) ? "name" : "link";
}
