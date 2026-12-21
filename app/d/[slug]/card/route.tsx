import { docCard, siteCard } from "@/lib/card";
import { checkLine, HOME_HEADLINE, HOME_SUBHEAD, readOnCard, replacedOn, startsOn } from "@/lib/copy";
import { longDate } from "@/lib/dates";
import { kindWords } from "@/lib/league";
import { CARD_COLUMNS, shareOf } from "@/lib/share";
import { replacementOf } from "@/lib/replacement-of";
import { publicClient } from "@/lib/supabase/server";

// One document's card. It always acts as a signed-out visitor, so an admin opening a hidden one can never leave its
// picture in a shared cache.
export async function GET(_: Request, { params }: RouteContext<"/d/[slug]/card">) {
  const { slug } = await params;
  const db = publicClient();
  const { data: doc } = await db.from("documents").select(CARD_COLUMNS).eq("slug", slug).maybeSingle();
  const share = shareOf(doc);
  if (!doc || !share) return siteCard(HOME_HEADLINE, HOME_SUBHEAD);
  const newer = await replacementOf(db, doc.id);
  return docCard({
    company: doc.company,
    kind: kindWords(doc.doc_type),
    value: share.value,
    readOn: readOnCard(longDate(doc.read_at.slice(0, 10))),
    from: share.upcoming ? startsOn(longDate(doc.effective_on)) : newer ? replacedOn(newer.effective_on && longDate(newer.effective_on)) : null,
    // The check date only while the check stands: it clears itself when the reading or its findings change.
    check: checkLine(doc.checked_at ? longDate(doc.checked_at.slice(0, 10)) : null),
  });
}
