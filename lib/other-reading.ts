import { isUpcoming } from "./dates";
import { canon } from "./sub-documents";

// A point a kind of document is not expected to answer (keeping data and deletion, on terms; changes, content, disputes
// and leaving, on a privacy policy) links to our reading of the company's other main document, when the public can
// read one (the PO, 27 Dec 2026). Only a document we hold: we never send a reader to look for one.
type Row = { id: string; slug: string; company: string; doc_type: string; service_kind?: string | null; read_at?: string | null; effective_on?: string | null };
export function otherReading<T extends Row>(doc: Row, all: T[]): T | null {
  const other = all.filter((d) => d.id !== doc.id && d.doc_type !== doc.doc_type && canon(d.company) === canon(doc.company) && !isUpcoming(d));
  const sameKind = other.filter((d) => (d.service_kind ?? null) === (doc.service_kind ?? null));
  const list = sameKind.length ? sameKind : other;
  return [...list].sort((a, b) => String(b.read_at ?? "").localeCompare(String(a.read_at ?? "")))[0] ?? null;
}
