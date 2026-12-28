import { docCard, siteCard } from "@/lib/card";
import { cardPlace } from "@/lib/card-place";
import { checkLine, readOnCard, replacedOn, startsOn } from "@/lib/copy";
import { isUpcoming, longDate } from "@/lib/dates";
import { kindOrTitle } from "@/lib/league";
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
  if (!doc || !share) return siteCard();
  const newer = await replacementOf(db, doc.id);
  const place = await cardPlace(doc, !!newer && !isUpcoming(newer));
  return docCard({
    company: doc.company,
    // Its own title for a document that is not main, so extra terms never pass for the main ones (28 Dec 2026).
    kind: kindOrTitle(doc),
    value: share.value,
    readOn: readOnCard(longDate(doc.read_at.slice(0, 10))),
    from: share.upcoming ? startsOn(longDate(doc.effective_on)) : newer ? replacedOn(newer.effective_on && longDate(newer.effective_on)) : null,
    // The check date only while the check stands: it clears itself when the reading or its findings change.
    check: checkLine(doc.checked_at ? longDate(doc.checked_at.slice(0, 10)) : null),
    place: place?.line ?? null,
  });
}
