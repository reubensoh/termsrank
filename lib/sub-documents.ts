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
  const found = quote.split(/\s+/).length <= 60 && flat(quote).length >= 8 && flat(text).includes(flat(quote));
  return found ? { kind: answer.kind, kind_quote: quote } : main;
}

// Held by the system: a sub-document whose kind no person has set.
export const heldBySystem = (d: { kind?: string | null; kind_by?: string | null }) => !!d.kind && d.kind !== "main" && d.kind_by !== "person";

// Where a held sub-document shows, for admins (the PO, 27 Dec 2026): under its company's published readings, matched by
// name only, as the document page matches them. When there are none it shows nowhere, and the readings its parent
// company has are listed, so an admin can see what is missing.
type Listed = { id?: string; company: string; parent: string | null; doc_type: string | null; status: string; industry: string | null; awaiting_check: boolean | null };
const sameName = (a: string | null, b: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const published = (d: Listed) => d.status === "done" && d.industry !== "Held" && !d.awaiting_check;
export function whereShown(d: Listed, docs: Listed[]) {
  const others = docs.filter((o) => o !== d && (d.id === undefined || o.id !== d.id) && published(o));
  const under = others.filter((o) => sameName(o.company, d.company));
  const parentHas = under.length || !d.parent ? [] : others.filter((o) => sameName(o.company, d.parent) || sameName(o.parent, d.parent));
  return { under, parentHas };
}
export const docName = (d: { company: string; doc_type: string | null }) => `${d.company.trim()} ${d.doc_type === "privacy" ? "Privacy" : "Terms"}`;
