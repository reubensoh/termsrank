import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LineMark } from "@/app/_ui/linemark";
import { POINT_PAGE, SITE } from "@/lib/copy";
import { docName } from "@/lib/league";
import { sharedPoint } from "@/lib/point-share";
import { madeBy } from "@/lib/public-reading";
import { labelWords, POINTS } from "@/lib/questions";
import { CARD } from "@/lib/share";
import { fragment, sourceHref } from "@/lib/show-url";

// One point of a reading, on its own address with its own picture (the PO, 2 Jan 2027). It shows what the reading
// page shows for that point, as a signed-out visitor sees it. A point that may not have a picture (not found, not
// steady, not in force yet, replaced, or on a dispute hold) goes to the whole reading, which says why.
export async function generateMetadata({ params }: PageProps<"/d/[slug]/point/[n]">) {
  const { slug, n } = await params;
  const s = await sharedPoint(slug, Number(n));
  if (!s?.point || !s.reading) return { robots: { index: false } };
  const { doc } = s.reading;
  const title = `${doc.company} ${docName(doc)}: ${POINTS[s.point.n - 1].q}`;
  const description = labelWords(s.point.label, s.point.n);
  const image = { url: `/d/${doc.slug}/point/${s.point.n}/card?v=${s.key}`, ...CARD, alt: `${title} ${description}` };
  return {
    title,
    description,
    alternates: { canonical: `/d/${doc.slug}/point/${s.point.n}` },
    openGraph: { siteName: SITE, type: "article", locale: "en_GB", title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function Page({ params }: PageProps<"/d/[slug]/point/[n]">) {
  const { slug, n } = await params;
  const s = await sharedPoint(slug, Number(n));
  if (!s?.reading) notFound();
  if (!s.point) redirect(`/d/${slug}`);
  const { doc } = s.reading;
  const p = s.point;
  return (
    <>
      <header className="doc-head">
        <h1>{doc.company}</h1>
        <p className="kind">
          <Link href={`/d/${doc.slug}`}>{docName(doc)}</Link>
        </p>
        <p className="dates ai-line">{madeBy(doc.checked_at)}</p>
      </header>
      <section className="points">
        <details open>
          <summary>
            <span className="n">{p.n}</span>
            <span className="q">
              {POINTS[p.n - 1].q}
              <small>{p.finding}</small>
            </span>
            <span className="l">{labelWords(p.label, p.n)}</span>
            <LineMark label={p.label} />
          </summary>
          <div className="body">
            <div className="quotes lg">
              {p.quotes.map((q, i) => (
                <blockquote key={i}>
                  <mark>{q.text}</mark>
                  <cite>
                    {q.section && `${q.section} · `}
                    <a href={fragment(sourceHref(doc.url), q.text)} target="_blank" rel="noopener nofollow">
                      See it in the document
                    </a>
                  </cite>
                </blockquote>
              ))}
            </div>
          </div>
        </details>
      </section>
      <p>
        <Link href={`/d/${doc.slug}`}>{POINT_PAGE.whole}</Link>
      </p>
    </>
  );
}
