import { DOC_COLUMNS } from "./columns";
import { isHidden, isSignedInOnly } from "./industries";
import { same } from "./region";
import { SUB_KINDS } from "./sub-documents";
import { serverClient } from "./supabase/server";

// A document the system held because it is not a main document (rules, an extra agreement, an add-on, website terms).
// It shows under its company's main document, and on its own page, without a score, a place or a median, and never in
// any table, count, search or share card. The database rule still hides it, so only these two server reads show it.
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

// Shown only when the system held it as a sub-document (never a hold a person set), it is finished and checked like any
// reading, and the viewer may see its old industry: Gambling and Adult only when signed in.
export const isShownSub = (d: SubRow, signedIn: boolean) =>
  d.status === "done" &&
  isHidden(d.industry) &&
  !!d.held_from &&
  !isHidden(d.held_from) &&
  (SUB_KINDS as readonly string[]).includes(d.kind ?? "") &&
  d.kind_by !== "person" &&
  !d.awaiting_check &&
  !d.site_refused &&
  !d.same_as &&
  (signedIn || !isSignedInOnly(d.held_from));

const SUB_FIELDS = "slug, company, title, doc_type, status, industry, held_from, kind, kind_by, awaiting_check, site_refused, same_as";

// Each column once: the public columns of a reading, and what decides whether it shows. Commas inside points(...) stay.
const ONE_FIELDS = [...new Set([SUB_FIELDS, DOC_COLUMNS].flatMap((s) => s.split(/,\s*(?![^()]*\))/)))].join(", ");

// The same company's sub-documents, by name only: the same site never links documents on its own.
export async function subDocumentsOf(company: string, signedIn: boolean): Promise<SubRow[]> {
  const name = company.trim();
  if (!name) return [];
  const { data } = await serverClient().from("documents").select(SUB_FIELDS).eq("industry", "Held").eq("status", "done");
  return ((data ?? []) as SubRow[])
    .filter((d) => same(d.company, name) && isShownSub(d, signedIn))
    .sort((a, b) => String(a.title).localeCompare(String(b.title), "en-GB"));
}

// One sub-document for its own page, with only the columns the public may read of any reading. Null unless shown.
export async function shownSub(slug: string, signedIn: boolean) {
  const { data } = await serverClient().from("documents").select(ONE_FIELDS).eq("slug", slug).maybeSingle();
  return data && isShownSub(data as unknown as SubRow, signedIn) ? (data as unknown as SubRow & Record<string, unknown>) : null;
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
