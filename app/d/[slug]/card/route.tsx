import { docCard, siteCard } from "@/lib/card";
import { HOME_HEADLINE, HOME_SUBHEAD, readOnCard, startsOn } from "@/lib/copy";
import { longDate } from "@/lib/dates";
import { kindWords } from "@/lib/league";
import { CARD_COLUMNS, shareOf } from "@/lib/share";
import { publicClient } from "@/lib/supabase/server";

// One document's card. It always acts as a signed-out visitor, so an admin opening a hidden one can never leave its
// picture in a shared cache.
export async function GET(_: Request, { params }: RouteContext<"/d/[slug]/card">) {
  const { slug } = await params;
  const { data: doc } = await publicClient().from("documents").select(CARD_COLUMNS).eq("slug", slug).maybeSingle();
  const share = shareOf(doc);
  if (!doc || !share) return siteCard(HOME_HEADLINE, HOME_SUBHEAD);
  return docCard({
    company: doc.company,
    kind: kindWords(doc.doc_type),
    value: share.value,
    readOn: readOnCard(longDate(doc.read_at.slice(0, 10))),
    from: share.upcoming ? startsOn(longDate(doc.effective_on)) : null,
  });
}
