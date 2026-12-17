import type { SupabaseClient } from "@supabase/supabase-js";
import { todayUtc } from "./dates";
import { isHidden } from "./industries";

// The newer version in force that has replaced a document, if there is one the public can see.
export async function replacementOf(db: SupabaseClient, id: string) {
  const { data } = await db
    .from("documents")
    .select("slug, effective_on, industry")
    .eq("replaces", id)
    .eq("status", "done")
    .eq("awaiting_check", false)
    .or(`effective_on.is.null,effective_on.lte.${todayUtc()}`)
    .order("effective_on", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return data && !isHidden(data.industry) ? (data as { slug: string; effective_on: string | null }) : null;
}
