import { addressHint, askFacts, decideParent, decideRegion, KIND_VERSION, type RegionAnswer } from "./region";
import { decideKind } from "./sub-documents";
import { regionFromAddress } from "./region-address";
import { busyNow } from "./busy";
import { leftOut } from "./left-out";
import { serverClient } from "./supabase/server";

// Find and save where a document applies, who provides the service and what kind of document it is, from the text we
// hold, in one small AI call. Never replaces a region, a parent or a kind a person set. "missingOnly" finds only what
// was never looked for, so a catch-up changes nothing already found. A failure here is no failed reading: the document
// waits in the admin page's list of facts to find.
// "answer" is the same call already asked by the reading, so it is asked once.
export async function findFacts(documentId: string, url: string, text: string, opts: { missingOnly?: boolean; answer?: RegionAnswer } = {}) {
  const db = serverClient();
  const { data: doc } = await db
    .from("documents")
    .select("company, doc_type, industry, industry_by, parent, region_by, parent_by, kind_by, held_from, region_checked_at, parent_checked_at, kind_checked_at")
    .eq("id", documentId)
    .maybeSingle();
  const regionFree = doc?.region_by !== "person" && !(opts.missingOnly && doc?.region_checked_at);
  const parentFree = doc?.parent_by !== "person" && !(opts.missingOnly && doc?.parent_checked_at);
  const kindFree = doc?.kind_by !== "person" && !(opts.missingOnly && doc?.kind_checked_at);
  if (!regionFree && !parentFree && !kindFree) return;
  const answer = opts.answer ?? (await askFacts(text));
  const now = new Date().toISOString();
  if (kindFree) {
    // A sub-document leaves every public list at once through the Held industry, and keeps the industry it had, so
    // "Show it anyway" puts it back. A document a person had already put in Held keeps that hold as theirs.
    const { kind, kind_quote } = decideKind(answer, doc?.doc_type ?? null, text);
    const systemHeld = doc?.held_from != null;
    const hold = kind !== "main" && doc?.industry !== "Held" ? { industry: "Held", held_from: doc?.industry ?? "Other" } : {};
    // A Held a person chose in /admin is theirs even when the system had held it first (28 Dec 2026).
    const personHeld = (doc as { industry_by?: string | null } | null)?.industry_by === "person";
    const release = kind === "main" && systemHeld && doc?.industry === "Held" && !personHeld ? { industry: doc!.held_from, held_from: null } : {};
    await db
      .from("documents")
      .update({ kind, kind_quote, kind_by: "reader", kind_checked_at: now, kind_version: KIND_VERSION, ...hold, ...release })
      .eq("id", documentId)
      .or("kind_by.is.null,kind_by.neq.person");
  }
  if (regionFree) {
    // A region is set only when the document's own quote proves it. Anything less leaves it empty, which says
    // nothing on the page, so no person is needed (the PO, 21 Dec 2026): no note, nothing to accept.
    const decided = decideRegion(answer, addressHint(url), text);
    // When the document's own words name no place, the address and the text may still agree on one (the PO, 23 Dec
    // 2026): grab.com/sg/ with terms written around Singapore. That region has no quote.
    const fromAddress = decided.applies_to ? null : regionFromAddress(url, text);
    const region = {
      ...decided,
      applies_to: decided.applies_to ?? fromAddress,
      region_quote: decided.applies_to ? decided.region_quote : null,
      region_flag: null,
      region_suggested: null,
    };
    await db
      .from("documents")
      .update({ ...region, region_by: region.applies_to ? "reader" : null, region_checked_at: now })
      .eq("id", documentId)
      .or("region_by.is.null,region_by.neq.person");
  }
  if (parentFree) {
    // Only a name a person has set groups services together (see decideParent).
    const { data: set } = await db.from("documents").select("parent").eq("parent_by", "person").not("parent", "is", null);
    const known = [...new Set((set ?? []).map((d) => String(d.parent).trim()).filter(Boolean))];
    const parent = decideParent(answer, doc?.company ?? "", text, known, doc?.parent ?? null);
    await db
      .from("documents")
      .update({ ...parent, parent_by: parent.parent ? "reader" : null, parent_checked_at: now })
      .eq("id", documentId)
      .or("parent_by.is.null,parent_by.neq.person");
  }
}

// Finished documents whose region or parent was never looked for. Never one we do not read again (lib/left-out.ts),
// never one being read now.
export type FactsRow = {
  id: string;
  url: string;
  status: string;
  region_checked_at: string | null;
  region_by: string | null;
  parent_checked_at: string | null;
  parent_by: string | null;
  kind_checked_at?: string | null;
  kind_by?: string | null;
  reading_started_at?: string | null;
};
export const factsToFind = <T extends FactsRow>(docs: T[]) =>
  docs.filter(
    (d) =>
      d.status === "done" &&
      ((!d.region_checked_at && d.region_by !== "person") ||
        (!d.parent_checked_at && d.parent_by !== "person") ||
        (!d.kind_checked_at && d.kind_by !== "person")) &&
      !leftOut(d.url) &&
      !busyNow(d),
  );
