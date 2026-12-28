import { isHidden, isSignedInOnly } from "./industries";
import { withinLimit } from "./quote-limit";
import type { RegionAnswer } from "./region";

// Sub-documents (the PO, 21 Dec 2026): we rank only a service's main terms and privacy policy. Rules for using a
// service, extra agreements for some users, add-ons and website-only terms are held from the public without a person.
// Holding changes no reading, label, mark or quote: only whether the document is listed. It is undone in one click
// in /admin, and then a person's choice stands.
export const SUB_KINDS = ["rules", "extra_agreement", "add_on", "website_only"] as const;
export type DocKind = "main" | (typeof SUB_KINDS)[number];

const flat = (s: string) =>
  s.toLowerCase().replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();

// A kind other than main stands only when its quote is in the text. A privacy policy is never website_only. Anything
// else counts as main, and is shown as today.
export function decideKind(answer: Pick<RegionAnswer, "kind" | "kind_quote">, docType: string | null, text: string): { kind: DocKind; kind_quote: string | null } {
  const quote = answer.kind_quote.trim();
  const main = { kind: "main" as const, kind_quote: null };
  if (answer.kind === "main") return main;
  if (answer.kind === "website_only" && docType !== "terms") return main;
  const found = withinLimit(quote) && flat(quote).length >= 8 && flat(text).includes(flat(quote));
  return found ? { kind: answer.kind, kind_quote: quote } : main;
}

// Held by the system: a sub-document whose kind no person has set.
export const heldBySystem = (d: { kind?: string | null; kind_by?: string | null }) => !!d.kind && d.kind !== "main" && d.kind_by !== "person";

// A document the public may read: a published reading, or a sub-document the system held and shows on its own page.
export type Linkable = {
  id?: string;
  slug?: string;
  company: string;
  parent?: string | null;
  parent_by?: string | null;
  title?: string | null;
  doc_type: string | null;
  status: string;
  industry: string | null;
  held_from?: string | null;
  kind?: string | null;
  kind_by?: string | null;
  awaiting_check: boolean | null;
  same_as?: string | null;
  site_refused?: boolean | null;
  read_at?: string | null;
  other_docs?: { name: string }[] | null;
};

// Published as the database rule has it: finished, not held, not waiting for a person. Gambling and Adult only for
// those who ticked 18 or over.
export const isPublished = (d: Linkable, adult: boolean) =>
  d.status === "done" && !isHidden(d.industry) && !d.awaiting_check && (adult || !isSignedInOnly(d.industry));

// Shown only when the system held it as a sub-document (never a hold a person set), it is finished and checked like any
// reading, and the viewer may see its old industry: Gambling and Adult only for those who ticked 18 or over.
export const isShownSub = (d: Linkable, adult: boolean) =>
  d.status === "done" &&
  isHidden(d.industry) &&
  !!d.held_from &&
  !isHidden(d.held_from) &&
  (SUB_KINDS as readonly string[]).includes(d.kind ?? "") &&
  d.kind_by !== "person" &&
  !d.awaiting_check &&
  !d.same_as &&
  (adult || !isSignedInOnly(d.held_from));

export const isVisible = (d: Linkable, adult: boolean) => isPublished(d, adult) || isShownSub(d, adult);

// A name as words to compare: no case, no "the", no possessive, and each word without a closing s, so "Meta AIs Terms"
// and "Meta AI Terms" are one name. Used only inside one company's documents, so the looseness stays small.
export const canon = (s: string) =>
  flat(s)
    .replace(/'s\b/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(" ")
    .filter((w) => w && w !== "the")
    .map((w) => (w.length > 2 && w.endsWith("s") ? w.slice(0, -1) : w))
    .join(" ");

export const titleOf = (d: Pick<Linkable, "title" | "doc_type">) => d.title?.trim() || (d.doc_type === "privacy" ? "Privacy Policy" : "Terms of Service");
// A document's name in a list: its company and title, once ("Bigco AI" with "Bigco AIs Terms" is "Bigco AIs Terms").
export const labelOf = (d: Pick<Linkable, "company" | "title" | "doc_type">) =>
  canon(titleOf(d)).startsWith(`${canon(d.company)} `) ? titleOf(d) : `${d.company.trim()} ${titleOf(d)}`;
const sameDoc = (a: Linkable, b: Linkable) => a === b || (!!a.id && a.id === b.id) || (!!a.slug && a.slug === b.slug);
const newest = (a: Linkable, b: Linkable) => String(b.read_at ?? "").localeCompare(String(a.read_at ?? ""));

// The document a held document names (the PO, 27 Dec 2026). The name is the reader's own, from the page's list of other
// documents that apply; no person picks the match. It matches a document under that company's name and title first
// ("Google Terms of Service"), or with no company named, the same company's ("Privacy Policy"). Failing that, one whose
// parent the reader found under that name ("Meta Terms of Service" is Facebook's, whose parent is Meta). Two companies
// matching is no match.
export function namedDoc<T extends Linkable>(name: string, from: Linkable, docs: T[]): T | null {
  const n = canon(name);
  if (!n) return null;
  const t = (d: T) => canon(titleOf(d));
  const owns = (owner: string | null | undefined, d: T) =>
    !!owner && !!canon(owner) && (n === canon(`${owner} ${titleOf(d)}`) || (n === t(d) && t(d).startsWith(`${canon(owner)} `)));
  const others = docs.filter((d) => !sameDoc(d, from));
  const byCompany = others.filter((d) => owns(d.company, d) || (n === t(d) && canon(d.company) === canon(from.company)));
  const byParent = others.filter((d) => d.parent_by !== "person" && owns(d.parent, d));
  for (const list of [byCompany, byParent]) {
    if (!list.length) continue;
    if (new Set(list.map((d) => canon(d.company))).size > 1) return null;
    return [...list].sort(newest)[0];
  }
  return null;
}

// Each name a held document gives, once, with the document it matches among those given, or null.
export function namesOf<T extends Linkable>(from: Linkable, docs: T[]): { name: string; doc: T | null }[] {
  const seen = new Set<string>();
  return (from.other_docs ?? [])
    .map((o) => o.name.trim())
    .filter((name) => {
      const k = canon(name);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((name) => ({ name, doc: namedDoc(name, from, docs) }));
}

// The held documents among docs that name this one. A held document of the same company is listed already, by name.
export function namedBy<T extends Linkable>(doc: Linkable, docs: T[], adult: boolean): T[] {
  return docs.filter(
    (s) => isShownSub(s, adult) && !sameDoc(s, doc) && canon(s.company) !== canon(doc.company) && namesOf(s, docs).some((m) => m.doc && sameDoc(m.doc, doc)),
  );
}

// Where a held document shows, for admins (the PO, 27 Dec 2026): under its company's published readings, by name, and
// under each document it names that the public can read. The names it gives that match nothing are listed too.
export function whereShown<T extends Linkable>(d: Linkable, docs: T[]) {
  const visible = docs.filter((o) => !sameDoc(o, d) && isVisible(o, false));
  const byName = visible.filter((o) => isPublished(o, false) && canon(o.company) === canon(d.company));
  const named = namesOf(d, visible);
  const under = [...byName, ...named.flatMap((m) => (m.doc && !byName.some((o) => sameDoc(o, m.doc!)) ? [m.doc] : []))];
  const missing = named.filter((m) => !m.doc).map((m) => m.name);
  return { under: under.filter((o, i) => under.findIndex((x) => sameDoc(x, o)) === i), missing };
}
export const docName = (d: { company: string; doc_type: string | null }) => `${d.company.trim()} ${d.doc_type === "privacy" ? "Privacy" : "Terms"}`;
