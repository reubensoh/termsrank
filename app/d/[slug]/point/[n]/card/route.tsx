import { pointCard, siteCard } from "@/lib/card";
import { checkLine } from "@/lib/copy";
import { longDate } from "@/lib/dates";
import { docName } from "@/lib/league";
import { sharedPoint } from "@/lib/point-share";
import { labelWords, POINTS } from "@/lib/questions";

// One point's picture. It always acts as a signed-out visitor; anything that may not have a picture gets the site's.
export async function GET(_: Request, { params }: RouteContext<"/d/[slug]/point/[n]/card">) {
  const { slug, n } = await params;
  const s = await sharedPoint(slug, Number(n));
  if (!s?.point || !s.reading) return siteCard();
  const { doc } = s.reading;
  return pointCard({
    company: doc.company,
    kind: docName(doc),
    question: POINTS[s.point.n - 1].q,
    answer: labelWords(s.point.label, s.point.n),
    quote: s.point.quote.text,
    check: checkLine(doc.checked_at ? longDate(doc.checked_at.slice(0, 10)) : null),
  });
}
