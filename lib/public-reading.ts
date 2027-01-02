import { checkLine, NOT_CHECKED, READING_AI } from "./copy";
import { isUpcoming, longDate } from "./dates";
import { showable } from "./industries";
import { docName } from "./league";
import { isMain, labelWords, POINTS, score, VALUE, type DocType, type Label } from "./questions";
import { withinLimit } from "./quote-limit";
import { replacementOf } from "./replacement-of";
import { siteUrl } from "./site-url";
import { publicClient, serverClient } from "./supabase/server";

// What a signed-out visitor may see of one reading, for its JSON copy and its point pictures (the PO, 2 Jan 2027).
// Never the model, the instructions' version, the draws, rejected or differing readings, or who checked it.
export const READING_COLUMNS =
  "id, slug, company, title, url, doc_type, service_kind, industry, status, awaiting_check, read_at, effective_on, checked_at, kind, points(n, label, finding, quotes)";

type Quote = { text: string; section: string | null };
export type PublicPoint = { n: number; label: Label; finding: string; quotes: Quote[] };
export type PublicDoc = {
  id: string;
  slug: string;
  company: string;
  title: string | null;
  url: string;
  doc_type: string | null;
  industry: string | null;
  status: string;
  awaiting_check: boolean;
  read_at: string | null;
  effective_on: string | null;
  checked_at: string | null;
  kind: string | null;
  points: PublicPoint[];
};

const day = (at: string | null) => (at ? at.slice(0, 10) : null);

// Read, published, and in an industry everyone may see: never Gambling, Adult or held, whoever asks.
export const isPublic = (d: PublicDoc | null): d is PublicDoc & { read_at: string } =>
  !!d && d.status === "done" && !d.awaiting_check && !!d.read_at && showable([d], false).length === 1;

// The score as the page shows it: a document that is not main and not ranked has none.
export function publicScore(d: Pick<PublicDoc, "doc_type" | "kind" | "points">) {
  const s = score(d.doc_type as DocType, d.points, VALUE, isMain(d));
  return !isMain(d) && !s.ranked ? null : Number(s.value.toFixed(1));
}

// One reading, as the public sees it, with the newer version that replaced it, if there is one in force.
export async function publicReading(slug: string) {
  const db = publicClient();
  const { data } = await db.from("documents").select(READING_COLUMNS).eq("slug", slug).maybeSingle();
  const doc = data as PublicDoc | null;
  if (!isPublic(doc)) return null;
  doc.points = [...doc.points].sort((a, b) => a.n - b.n);
  const newer = await replacementOf(db, doc.id);
  return { doc, newer: newer && !isUpcoming(newer) ? newer : null, upcoming: isUpcoming(doc) };
}

// A document on a dispute hold shows no point pictures. The flag is private, so the server key reads it.
export async function onDisputeHold(id: string) {
  const { data } = await serverClient().from("documents").select("dispute_hold").eq("id", id).maybeSingle();
  return data?.dispute_hold !== false;
}

// The line every reading carries under its title: made by AI, and checked by us or not.
export const madeBy = (checkedAt: string | null) => `${READING_AI} ${checkLine(checkedAt ? longDate(checkedAt.slice(0, 10)) : null) ?? NOT_CHECKED}`;

// The JSON copy: only what the page shows, plus the date it was read, the check, and where to read more.
export function readingJson(r: NonNullable<Awaited<ReturnType<typeof publicReading>>>) {
  const { doc, newer, upcoming } = r;
  const base = siteUrl();
  return {
    company: doc.company,
    document: docName(doc),
    page: `${base}/d/${doc.slug}`,
    source: doc.url,
    read_on: day(doc.read_at),
    starts_on: upcoming ? day(doc.effective_on) : null,
    replaced_by: newer ? `${base}/d/${newer.slug}` : null,
    checked_on: day(doc.checked_at),
    made_by: madeBy(doc.checked_at),
    score: publicScore(doc),
    points: doc.points.map((p) => ({
      n: p.n,
      question: POINTS[p.n - 1].q,
      label: p.label,
      answer: labelWords(p.label, p.n),
      finding: p.finding,
      quotes: p.quotes.map((q) => ({ text: q.text, section: q.section || null })),
    })),
    method: `${base}/method`,
  };
}

// A point may have its own picture only when it says something and quotes the document for it, within the quote
// limit, on a reading that is in force, not replaced and not on a dispute hold.
export function pointOf(r: NonNullable<Awaited<ReturnType<typeof publicReading>>>, n: number) {
  const p = r.doc.points.find((x) => x.n === n);
  if (!p || p.label === "X" || p.label === "U" || r.upcoming || r.newer) return null;
  const quote = p.quotes.find((q) => q.text && withinLimit(q.text));
  return quote ? { ...p, quote } : null;
}
