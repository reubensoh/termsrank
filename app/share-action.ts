"use server";

import { headers } from "next/headers";
import { CARD_COLUMNS, shareOf } from "@/lib/share";
import { getViewer, visitorClient } from "@/lib/supabase/server";
import { countShare, countsAsView } from "@/lib/views";

// A press on a document's own share buttons (the PO, 28 Dec 2026). Only a page that may be shared counts, read as
// the visitor sees it, and by the same rules as a view: never an admin, a page waiting for a check, or a robot.
// Nothing about the person or the network is sent or kept: only the document's address comes in.
export async function shareCounted(slug: string) {
  if (typeof slug !== "string" || !/^[a-z0-9.-]{1,200}$/.test(slug)) return;
  try {
    const supabase = await visitorClient();
    const { data: doc } = await supabase.from("documents").select(CARD_COLUMNS).eq("slug", slug).maybeSingle();
    if (!doc || !shareOf(doc)) return;
    if (!countsAsView(await headers(), await getViewer(), doc)) return;
    await countShare(doc.id);
  } catch {
    // A share that cannot be counted is still a share: the visitor never sees an error for it.
  }
}
