import { addressHint, askFacts, decideParent, decideRegion } from "./region";
import { busyNow } from "./busy";
import { leftOut } from "./left-out";
import { serverClient } from "./supabase/server";

// Find and save where a document applies and who provides the service, from the text we hold, in one small AI call.
// Never replaces a region or a parent a person set. A failure here is no failed reading: the document waits in the
// admin page's list of facts to find.
export async function findFacts(documentId: string, url: string, text: string) {
  const db = serverClient();
  const { data: doc } = await db.from("documents").select("company, region_by, parent_by").eq("id", documentId).maybeSingle();
  const regionFree = doc?.region_by !== "person";
  const parentFree = doc?.parent_by !== "person";
  if (!regionFree && !parentFree) return;
  const answer = await askFacts(text);
  const now = new Date().toISOString();
  if (regionFree) {
    const region = decideRegion(answer, addressHint(url), text);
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
    const parent = decideParent(answer, doc?.company ?? "", text, known);
    await db
      .from("documents")
      .update({ ...parent, parent_by: parent.parent ? "reader" : null, parent_checked_at: now })
      .eq("id", documentId)
      .or("parent_by.is.null,parent_by.neq.person");
  }
}

export const FIND_FACTS_AT_ONCE = 6;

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
  reading_started_at?: string | null;
};
export const factsToFind = <T extends FactsRow>(docs: T[]) =>
  docs.filter(
    (d) =>
      d.status === "done" &&
      ((!d.region_checked_at && d.region_by !== "person") || (!d.parent_checked_at && d.parent_by !== "person")) &&
      !leftOut(d.url) &&
      !busyNow(d),
  );
