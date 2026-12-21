import { addressHint, askRegion, decideRegion } from "./region";
import { busyNow } from "./busy";
import { leftOut } from "./left-out";
import { serverClient } from "./supabase/server";

// Find and save where a document applies, from the text we hold. Never replaces a region a person set. A failure here
// is no failed reading: the document waits in the admin page's list of regions to find.
export async function findRegion(documentId: string, url: string, text: string) {
  const db = serverClient();
  const { data: doc } = await db.from("documents").select("region_by").eq("id", documentId).maybeSingle();
  if (doc?.region_by === "person") return;
  const answer = await askRegion(text);
  const result = decideRegion(answer, addressHint(url), text);
  await db
    .from("documents")
    .update({ ...result, region_by: result.applies_to ? "reader" : null, region_checked_at: new Date().toISOString() })
    .eq("id", documentId)
    .or("region_by.is.null,region_by.neq.person");
}

export const FIND_REGIONS_AT_ONCE = 6;

// Finished documents whose region was never looked for. Never one we do not read again (lib/left-out.ts).
export type RegionRow = { id: string; url: string; status: string; region_checked_at: string | null; region_by: string | null; reading_started_at?: string | null };
export const regionsToFind = <T extends RegionRow>(docs: T[]) =>
  docs.filter((d) => d.status === "done" && !d.region_checked_at && d.region_by !== "person" && !leftOut(d.url) && !busyNow(d));
