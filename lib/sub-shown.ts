import { DOC_COLUMNS } from "./columns";
import { same } from "./region";
import { isShownSub, isVisible, labelOf, namedBy, namesOf, type Linkable } from "./sub-documents";
import { serverClient } from "./supabase/server";

// A document the system held because it is not a main document (rules, an extra agreement, an add-on, website terms).
// It shows under its company's main document, and on its own page, without a score, a place or a median, and never in
// any table, count, search or share card. The database rule still hides it, so only the server reads below show it.
export type SubRow = {
  slug: string;
  company: string;
  title: string | null;
  doc_type: string;
  status: string;
  industry: string | null;
  held_from: string | null;
  kind: string | null;
  kind_by: string | null;
  awaiting_check: boolean | null;
  site_refused: boolean | null;
  same_as: string | null;
};

export { isShownSub };

const SUB_FIELDS = "slug, company, title, doc_type, status, industry, held_from, kind, kind_by, awaiting_check, site_refused, same_as";

// Each column once: the public columns of a reading, and what decides whether it shows. Commas inside points(...) stay.
const ONE_FIELDS = [...new Set([SUB_FIELDS, DOC_COLUMNS].flatMap((s) => s.split(/,\s*(?![^()]*\))/)))].join(", ");

// The same company's sub-documents, by name only: the same site never links documents on its own.
export async function subDocumentsOf(company: string, adult: boolean): Promise<SubRow[]> {
  const name = company.trim();
  if (!name) return [];
  const { data } = await serverClient().from("documents").select(SUB_FIELDS).eq("industry", "Held").eq("status", "done");
  return ((data ?? []) as SubRow[])
    .filter((d) => same(d.company, name) && isShownSub(d, adult))
    .sort((a, b) => String(a.title).localeCompare(String(b.title), "en-GB"));
}

// One sub-document for its own page, with only the columns the public may read of any reading. Null unless shown.
export async function shownSub(slug: string, adult: boolean) {
  const { data } = await serverClient().from("documents").select(ONE_FIELDS).eq("slug", slug).maybeSingle();
  return data && isShownSub(data as unknown as SubRow, adult) ? (data as unknown as SubRow & Record<string, unknown>) : null;
}

// The company's main document the public may see, for the way back from a sub-document. Null when there is none.
export async function mainOf(company: string): Promise<string | null> {
  const { visitorClient } = await import("./supabase/server");
  const { data } = await (await visitorClient()).from("documents").select("slug, company, read_at").eq("status", "done");
  const mine = ((data ?? []) as { slug: string; company: string; read_at: string | null }[])
    .filter((d) => same(d.company, company))
    .sort((a, b) => String(b.read_at).localeCompare(String(a.read_at)));
  return mine[0]?.slug ?? null;
}

// What a document is read with (the PO, 27 Dec 2026): the documents a held one names, and the held ones that name it.
// Only documents the viewer may read are matched or listed, and only their slug and names leave this function.
export const LINK_FIELDS =
  "id, slug, company, parent, parent_by, title, doc_type, status, industry, held_from, kind, kind_by, awaiting_check, same_as, read_at, other_docs";
export type ReadWith = { named: { name: string; slug: string | null; label: string | null }[]; namedBy: { slug: string; label: string }[] };
export async function readWith(slug: string, adult: boolean): Promise<ReadWith> {
  const { data } = await serverClient().from("documents").select(LINK_FIELDS).eq("status", "done");
  const docs = ((data ?? []) as (Linkable & { slug: string })[]).filter((d) => isVisible(d, adult));
  const doc = docs.find((d) => d.slug === slug);
  if (!doc) return { named: [], namedBy: [] };
  const label = labelOf;
  return {
    named: isShownSub(doc, adult) ? namesOf(doc, docs).map((m) => ({ name: m.name, slug: m.doc?.slug ?? null, label: m.doc ? label(m.doc) : null })) : [],
    namedBy: namedBy(doc, docs, adult).map((d) => ({ slug: d.slug, label: label(d) })),
  };
}

// What a document that is not main adds to (28 Dec 2026): every document its own text names, so it never passes for the
// company's main terms, even when we hold none of them. Those we have read and the viewer may see are linked, matched
// as readWith matches them. None for a main document.
export async function addsTo(slug: string, adult: boolean): Promise<{ slug: string | null; label: string }[]> {
  const { data } = await serverClient().from("documents").select(LINK_FIELDS).eq("status", "done");
  const docs = ((data ?? []) as (Linkable & { slug: string })[]).filter((d) => isVisible(d, adult));
  const doc = docs.find((d) => d.slug === slug);
  if (!doc || !doc.kind || doc.kind === "main") return [];
  const out = new Map<string, { slug: string | null; label: string }>();
  for (const m of namesOf(doc, docs)) {
    if (m.doc?.slug === doc.slug) continue;
    const label = m.doc ? labelOf(m.doc) : m.name;
    out.set(m.doc?.slug ?? `name:${label}`, { slug: m.doc?.slug ?? null, label });
  }
  return [...out.values()];
}

// A held document's reading, for the person who added it only (the PO, 27 Dec 2026): we paid for it and they asked
// for it, so it is live for them alone, never on the main site. The caller checks who is asking. Null until finished.
export async function heldReading(slug: string) {
  const { data } = await serverClient().from("documents").select(ONE_FIELDS).eq("slug", slug).maybeSingle();
  return data && (data as unknown as SubRow).status === "done" ? (data as unknown as SubRow & Record<string, unknown>) : null;
}
