import { cardPlace } from "@/lib/card-place";
import Link from "next/link";
import { ViewTransition } from "react";
import { readingName } from "@/lib/reading-name";
import { after } from "next/server";
import { headers } from "next/headers";
import { countsAsView, countView, firstOpening } from "@/lib/views";
import { CLARITY_WEIGHTS, clarity, isMeasures, measure, type ClarityMeasures, type ClarityPart } from "@/lib/clarity";
import { checkLine, MARK_KEY, NOT_CHECKED, NOT_FOUND, READING_AI } from "@/lib/copy";
import { BUSY, CLARITY_HEADING, CLARITY_NOT_RANKED, CLARITY_TABLE, clarityWeightsLine, CLARITY_SCORE, CLARITY_NOT_SCORED, newVersion, REPLACED, replacedOn, SEE_NEW, SEE_NOW, SEE_OLD, shareText, SITE, startsOn, adminHidden, SIGN_IN_TO_SEE, OVER_18, notYetInForce, companyLine, appliesLine, PASTE_OWN, UNSTEADY, MAIN_SCORE, rankedLine, industryMedianLine, pointsHeading, answersHeading, companyPlace } from "@/lib/copy";
import { isUpcoming, longDate, tidyDate } from "@/lib/dates";
import { pasteOwn, readPasted, showAnyway } from "@/app/actions";
import { RegionFlags } from "@/app/_ui/region-flags";
import { flagsOf } from "@/lib/region-address";
import { reservesText } from "@/lib/not-read";
import { readingsOn } from "@/lib/readings-switch";
import { isHidden, isSignedInOnly, seesAdult } from "@/lib/industries";
import { notFound, redirect } from "next/navigation";
import { Live } from "@/app/_ui/live";
import { ShareRow } from "@/app/_ui/share-row";
import { PendingButton } from "@/app/_ui/pending-button";
import { OpenAll } from "@/app/_ui/open-all";
import { LineMark } from "@/app/_ui/linemark";
import { audienceOf, docName, industryOf, isMain, leagueOf, loadLeague, medianFrom, medianOf, MIN_FOR_MEDIAN, ordinal } from "@/lib/league";
import { companyBoard, companyPlaceOf, heldKeys, loadMixed } from "@/lib/companies";
import { fragment, shortUrl, sourceHref } from "@/lib/show-url";
import { applies, labelWords, notCovered, PASTE_TRIES, POINTS, score, VALUE, type DocType, type Label } from "@/lib/questions";
import { sourceOf, versionsOf } from "@/lib/replaces";
import { CARD, CARD_COLUMNS, shareOf } from "@/lib/share";
import { DOC_COLUMNS, HELD_COLUMNS } from "@/lib/columns";
import { getViewer, publicClient, serverClient, visitorClient } from "@/lib/supabase/server";
import { replacementOf } from "@/lib/replacement-of";
import { addsTo, heldReading, mainOf, shownSub, subDocumentsOf } from "@/lib/sub-shown";
import { POINT_PAGE } from "@/lib/copy";
import { ADDS_TO, ADMIN_HELD_HERE, ADMIN_HELD_KIND, ADMIN_PROBLEMS, PASTE_HOW, SEE_OTHER, SUB_DOCS } from "@/lib/copy";
import { otherReading } from "@/lib/other-reading";
import { heldBySystem, SUB_KINDS } from "@/lib/sub-documents";
import { isWaiting } from "@/lib/wait-list";
import { AFTER_LINK, CARRY_ON } from "@/lib/copy";
import { failedParagraph, failureWords, heldAs, pasteClosed } from "@/lib/after-link";
import { leftOut } from "@/lib/left-out";

type Quote = { text: string; section: string };


export async function generateMetadata({ params }: PageProps<"/d/[slug]">) {
  const { slug } = await params;
  const supabase = await visitorClient();
  const { data } = await supabase.from("documents").select(CARD_COLUMNS).eq("slug", slug).maybeSingle();
  // An address we hold nothing at is a 404, and its tab says so (29 Dec 2026). A held or unfinished document keeps
  // "Reading": its page exists, though the public sees nothing of it.
  if (!data) {
    const { data: held } = await serverClient().from("documents").select("id").eq("slug", slug).maybeSingle();
    if (!held) return { title: NOT_FOUND.title, robots: { index: false } };
  }
  // A link preview never names a company shown to signed-in people only.
  const title = data && !isHidden(data.industry) && !isSignedInOnly(data.industry) ? `${data.company} ${data.title}`.trim() : "Reading";
  const share = shareOf(data);
  // Search engines index a document only where a share link may name it (the PO, 26 Dec 2026): read, published, and
  // in an industry everyone may see. Never Gambling or Adult, a held or unfinished one, or a failed link.
  if (!share) return { title, robots: { index: false } };
  // The place and its day are in the picture's address too, so a new place makes a new picture (28 Dec 2026).
  const newer = await replacementOf(publicClient(), data!.id);
  const place = await cardPlace(data!, !!newer && !isUpcoming(newer));
  const image = { url: place ? `${share.card}-${place.key}` : share.card, ...CARD, alt: shareText(share.name, share.value) };
  return {
    title,
    description: share.description,
    // Its JSON copy, for programs (the PO, 2 Jan 2027).
    alternates: { canonical: `/d/${data!.slug}`, types: { "application/json": `/d/${data!.slug}/reading.json` } },
    openGraph: { siteName: SITE, type: "article", locale: "en_GB", title: share.name, description: share.description, url: share.url, images: [image] },
    twitter: { card: "summary_large_image", title: share.name, description: share.description, images: [image] },
  };
}

export const maxDuration = 300; // a pasted text is read from here

const PASTE_PROBLEMS: Record<string, readonly string[]> = { short: AFTER_LINK.paste.short, long: AFTER_LINK.paste.long, limit: AFTER_LINK.home.limit };

export default async function Page({ params, searchParams }: PageProps<"/d/[slug]">) {
  const { slug } = await params;
  const { problem } = await searchParams;
  const supabase = await visitorClient();
  // Only the columns the public may read: who added a link, its error and its tries stay behind the server key.
  const { data: doc } = await supabase.from("documents").select(DOC_COLUMNS).eq("slug", slug).maybeSingle();
  if (!doc || doc.status !== "done") {
    // The database rule hides these rows from the public. Say so plainly, and show nothing of the document.
    // An unfinished or failed link is read here, for this one page, never listed.
    const { data: held } = await serverClient().from("documents").select(HELD_COLUMNS).eq("slug", slug).maybeSingle();
    if (!held) notFound();
    // A repeat of a document we hold opens that one (the repeat check).
    if (held.same_as) {
      const { data: first } = await serverClient().from("documents").select("slug").eq("id", held.same_as).maybeSingle();
      if (first) redirect(`/d/${first.slug}`);
    }
    if (!doc) {
      // A document held as not a main one shows without a score, a place or a median (subPage).
      if (isHidden(held.industry)) {
        const viewer = await getViewer();
        const sub = await shownSub(slug, seesAdult(viewer));
        if (sub) return await subPage(sub);
        // The person who added it sees its reading, live for them alone (the PO, 27 Dec 2026). Gambling and Adult still
        // need the 18 or over tick.
        if (viewer && viewer.id === held.created_by && held.status === "done") {
          if (isSignedInOnly(held.held_from) && !seesAdult(viewer)) return <Over18Notice />;
          const mine = await heldReading(slug);
          if (mine) return await subPage(mine, heldAs(held));
        }
        return await heldNotice(heldAs(held), held.company);
      }
      if (isSignedInOnly(held.industry)) {
        const viewer = await getViewer();
        if (!viewer) return <Notice lines={[SIGN_IN_TO_SEE]} signIn />;
        if (!seesAdult(viewer)) return <Over18Notice />;
      }
      if (held.awaiting_check)
        return (
          <div className="waiting">
            <NotPublished pasted={held.paste_count > 0} />
          </div>
        );
    }
    if (held.status !== "done") return await progress({ ...held, slug }, problem);
    // The reading finished between our two looks at it: the first saw it unfinished, the second finished. Open the
    // page again, which now finds it finished. This cannot repeat: both looks read the same row.
    if (doc) redirect(`/d/${slug}`);
    notFound();
  }
  const hidden = isHidden(doc.industry);
  const signedInOnly = isSignedInOnly(doc.industry);
  const viewer = hidden || signedInOnly ? await getViewer() : null;
  if (hidden && !viewer?.isAdmin) return await heldNotice("addOn", doc.company);
  if (signedInOnly && !viewer) return <Notice lines={[SIGN_IN_TO_SEE]} signIn />;
  if (signedInOnly && !seesAdult(viewer)) return <Over18Notice />;
  // Counted after the page is sent. Only the document and the day are kept, never who viewed it.
  const h = await headers();
  if (countsAsView(h, viewer ?? (await getViewer()), doc) && firstOpening(h, doc.id)) after(() => countView(doc.id));

  const type = doc.doc_type as DocType;
  const points = (doc.points as { n: number; label: Label; finding: string; quotes: Quote[] }[]).sort((a, b) => a.n - b.n);
  const s = score(type, points, VALUE, isMain(doc));
  const noNumber = !isMain(doc) && !s.ranked;
  const measures = await measuresOf(doc);
  const clear = measures ? clarity(measures) : null;
  const share = shareOf(doc);
  const others = (doc.other_docs ?? []) as { name: string; quote: string }[];
  // The document's own league gives its place and its median.
  const { all, docs: current, leagues } = await loadLeague();
  const { older, newer } = versionsOf(doc, all);
  const upcoming = isUpcoming(doc);
  const replaced = !!newer && !isUpcoming(newer);
  const source = sourceHref(sourceOf(doc, all));
  const otherDoc = otherReading(doc, current);
  const key = leagueOf({ service_kind: doc.service_kind ?? null, doc_type: type });
  const league = leagues[key];
  const readOn = new Date(doc.read_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const place = league.rows.find((d) => d.id === doc.id)?.rank;
  // The medians are the document's own industry inside its table (the PO, 26 Dec 2026), each only from 5 documents, as
  // on the home page's industry tables. A document with no industry has no industry median.
  const industry = (doc.industry ?? "").trim();
  const inIndustry = industry ? league.rows.filter((d) => industryOf(d) === industry) : [];
  const median = medianFrom(inIndustry);
  const clarities = inIndustry.filter(isMain).map((d) => d.clarity).filter((c): c is number => c != null);
  const clarityMedian = clarities.length >= MIN_FOR_MEDIAN ? medianOf(clarities) : null;
  // The same company's documents held as not main ones, linked by name only, never ranked.
  const adult = seesAdult(viewer ?? (await getViewer()));
  const subs = await subDocumentsOf(doc.company, adult);
  // Its company's place on the company board, for the same viewer, so the count matches what they can see (1 Jan 2027).
  // Only for a document the board counts. If the looks at mixed companies cannot be read, the line does not show.
  const held = place && isMain(doc) ? (adult ? new Set<string>() : await loadMixed(serverClient()).then(heldKeys, () => null)) : null;
  const companyAt = held ? companyPlaceOf(companyBoard(current, audienceOf({ service_kind: doc.service_kind ?? null }), held), doc.id) : null;
  const addsToList = isMain(doc) ? [] : await addsTo(slug, adult);
  // Point links only where a signed-out visitor sees this reading, in force and not replaced.
  const pointLinks = !hidden && !signedInOnly && !doc.awaiting_check && !upcoming && !replaced;
  const back = key === "consumer-terms" ? "/" : `/?${new URLSearchParams({ ...(key.startsWith("business") ? { for: "business" } : {}), ...(key.endsWith("privacy") ? { kind: "privacy" } : {}) })}`;

  return (
    <>
      <p className="back">
        {/* The arrow alone says back (the PO and Grace, 21 Dec 2026). Screen readers hear "Back". */}
        <Link href={back} aria-label="Back" className="arrow">
          ←
        </Link>
      </p>
      {hidden && <p className="problem">{adminHidden(doc.industry)}</p>}
      {/* Why it waits, and thanks, for the person who added it: only they see it until it is published. */}
      {doc.awaiting_check && (
        <div className="problem">
          <NotPublished pasted={await pastedFor(doc.id)} own />
        </div>
      )}
      <header className="doc-head">
        <div className="co">
          {doc.industry} · {doc.service_kind === "business" ? "For businesses" : "For consumers"}
          {upcoming && <span className="from">{startsOn(longDate(doc.effective_on))}</span>}
          {replaced && <span className="from">{replacedOn(newer.effective_on && longDate(newer.effective_on))}</span>}
        </div>
        <h1>{doc.company}</h1>
        {/* The title is the link to the page we read, in place of a line of its own (the PO, 28 Dec 2026). */}
        <p className="kind">
          <a href={source} rel="noopener nofollow" target="_blank">
            {docName({ company: doc.company, title: doc.title, doc_type: type })}
          </a>
          {/* A replaced version keeps its reading date beside the link: the live page may now say something else. */}
          {replaced && <span className="site"> · Read on {readOn}</span>}
        </p>
        {/* Every reading says AI made it, directly under its title, before any score, mark or finding (28 Dec 2026). */}
        <p className="dates ai-line">
          {READING_AI} {checkLine(doc.checked_at ? longDate(doc.checked_at.slice(0, 10)) : null) ?? NOT_CHECKED}
        </p>
        {/* A document that is not a main one says which main documents it adds to (28 Dec 2026). */}
        {/* The documents its own text says also apply, as a lead line and a list (28 Dec 2026). The reader's list says
            only that they also apply, never which is the main one. */}
        {addsToList.length > 0 && (
          <div className="dates adds-to">
            <p>
              <b>{ADDS_TO.lead}</b>
            </p>
            <ul>
              {addsToList.map((d) => (
                <li key={d.label}>{d.slug ? <Link href={`/d/${d.slug}`}>{d.label}</Link> : d.label}</li>
              ))}
            </ul>
            <p>{ADDS_TO.together}</p>
          </div>
        )}
        {doc.applies_to && (
          <p className="dates region">
            <RegionFlags flags={flagsOf(doc.applies_to)} />
            {appliesLine(doc.applies_to)}
          </p>
        )}
        {doc.applies_to && doc.region_quote && (
          <div className="quotes others">
            <blockquote>
              <mark>{doc.region_quote}</mark>
              <cite>
                <a href={fragment(source, doc.region_quote)} target="_blank" rel="noopener nofollow">
                  See it in the document
                </a>
              </cite>
            </blockquote>
          </div>
        )}
        {doc.parent && <p className="dates">{companyLine(doc.parent, doc.parent_kind)}</p>}
        {doc.parent && doc.parent_quote && (
          <div className="quotes others">
            <blockquote>
              <mark>{doc.parent_quote}</mark>
              <cite>
                <a href={fragment(source, doc.parent_quote)} target="_blank" rel="noopener nofollow">
                  See it in the document
                </a>
              </cite>
            </blockquote>
          </div>
        )}
        {upcoming && (
          <p className="dates">
            <b>{notYetInForce(longDate(doc.effective_on))}</b> {older && <Link href={`/d/${older.slug}`}>{SEE_NOW}</Link>}
          </p>
        )}
        {newer && (
          <p className="dates">
            <b>{replaced ? REPLACED : newVersion(longDate(newer.effective_on!))}</b> <Link href={`/d/${newer.slug}`}>{SEE_NEW}</Link>
          </p>
        )}
        {!upcoming && older && (
          <p className="dates">
            <Link href={`/d/${older.slug}`}>{SEE_OLD}</Link>
          </p>
        )}
        <p className="dates">
          Think we got something wrong? Tell us at{" "}
          <a href="mailto:support@termsrank.com">support@termsrank.com</a>. Quote the section and we will check.
        </p>
        {share && <ShareRow slug={doc.slug} url={share.url} linkedin={share.linkedin} x={share.x} />}
      </header>

      <section className="band">
        <div>
          <p className="score-head">{MAIN_SCORE}</p>
          {/* A document that is not main and not ranked shows no number (28 Dec 2026): its silent points would make a
              low score that says nothing about the company's deal. */}
          {noNumber ? (
            <p className="scored too-few">{ADDS_TO.tooFew}</p>
          ) : (
            <div className="big num">
              {s.value.toFixed(1)}
              <small> / 100</small>
              <div className="bar">
                <i style={{ width: `${s.value}%` }} />
                {median != null && <u style={{ left: `${median}%` }} />}
              </div>
            </div>
          )}
          {/* A main document is ranked whenever its reading is complete (tests/ranking.test.ts); a document that is not
              main is ranked when it answers 4 points itself. A missing place means too few points. */}
          {place ? (
            <p className="rank">
              <b>{rankedLine(ordinal(place), league.rows.length, key)}</b>
            </p>
          ) : null}
          {companyAt ? (
            <p className="rank company-place">{companyPlace(companyAt.name, `${companyAt.shared ? "=" : ""}${ordinal(companyAt.rank)}`, companyAt.of)}</p>
          ) : null}
          {median != null && !noNumber && <p className="scored">{industryMedianLine(median)}</p>}
        </div>
        {clear && (
          <div className="clar">
            <p className="clar-head">{CLARITY_SCORE}</p>
            {/* The same size as the main score, lighter, on the same line (the art director, 26 Dec 2026). */}
            <div className="big lite num">
              {clear.score.toFixed(1)}
              <small> / 100</small>
            </div>
            {clarityMedian != null && <p className="scored med">{industryMedianLine(clarityMedian)}</p>}
          </div>
        )}
      </section>

      <h2 className="ask">{noNumber ? answersHeading(s.found) : pointsHeading(s.applying)}</h2>
      <div className="strip">
        {points.map((p) => (
          <div key={p.n}>
            <LineMark label={p.label} muted={!applies(type, p.n, p.label)} />
            {POINTS[p.n - 1].short}
          </div>
        ))}
      </div>
      <div className="key">
        <span><LineMark label="C" /> {MARK_KEY.C}</span>
        <span><LineMark label="R" /> {MARK_KEY.R}</span>
        <span><LineMark label="X" /> {MARK_KEY.X}</span>
      </div>

      <div className="tools">
        <OpenAll />
      </div>
      <section className="points">
        {points.map((p) => {
          const counts = applies(type, p.n, p.label);
          return (
            <details key={p.n} open={p.n === points.find((x) => x.label !== "X" && x.label !== "U")?.n}>
              <summary>
                <span className="n">{p.n}</span>
                <span className="q">
                  {POINTS[p.n - 1].q}
                  <small>
                    {p.finding}
                    {!counts && p.label !== "U" && <> {notCovered(type)}</>}
                  </small>
                </span>
                <span className="l">{labelWords(p.label, p.n)}</span>
                <LineMark label={p.label} muted={!counts} />
              </summary>
              <div className="body">
                {p.quotes.length === 0 && <p className="small">{p.label === "U" ? UNSTEADY : "No quote for this point."}</p>}
                {!counts && p.label !== "U" && otherDoc && (
                  <p className="small see-other">
                    <Link href={`/d/${otherDoc.slug}`}>{otherDoc.doc_type === "privacy" ? SEE_OTHER.privacy(doc.company) : SEE_OTHER.terms(doc.company)}</Link>
                  </p>
                )}
                <div className={p.label === "R" || p.label === "N" ? "quotes lg" : "quotes"}>
                  {p.quotes.map((q, i) => (
                    <blockquote key={i}>
                      <mark>{q.text}</mark>
                      <cite>
                        {q.section && `${q.section} · `}
                        <a href={fragment(source, q.text)} target="_blank" rel="noopener nofollow">
                          See it in the document
                        </a>
                      </cite>
                    </blockquote>
                  ))}
                </div>
                {/* Its own address and picture, where a point may have one (the PO, 2 Jan 2027). */}
                {pointLinks && p.label !== "X" && p.label !== "U" && p.quotes.length > 0 && (
                  <p className="small">
                    <Link href={`/d/${doc.slug}/point/${p.n}`}>{POINT_PAGE.link}</Link>
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </section>

      {subs.length > 0 && (
        <section className="sec">
          <h2>{SUB_DOCS.heading(doc.company)}</h2>
          <p className="small">{SUB_DOCS.intro}</p>
          <ul className="subdocs">
            {subs.map((d) => (
              <li key={d.slug}>
                <Link href={`/d/${d.slug}`}>{docName(d)}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}


      {others.length > 0 && (
        <section className="sec">
          <h2>
            Other documents this page says apply
            <span>{others.length} found</span>
          </h2>
          <div className="quotes others">
            {others.map((o, i) => (
              <blockquote key={i}>
                <b>{o.name}</b>
                <mark>{o.quote}</mark>
                <cite>
                  <a href={fragment(source, o.quote)} target="_blank" rel="noopener nofollow">
                    See it in the document
                  </a>
                </cite>
              </blockquote>
            ))}
          </div>
          <p className="small">We read this page only, not the documents it lists.</p>
        </section>
      )}

      {measures && clear && (
        <section className="sec" id="clarity">
          <h2>{CLARITY_HEADING}</h2>
          <table className="sums">
            <thead>
              <tr>
                <th>{CLARITY_TABLE.measure}</th>
                <th>{CLARITY_TABLE.value}</th>
                <th>{CLARITY_TABLE.score}</th>
              </tr>
            </thead>
            <tbody>
              {SUMS.map(([part, name, value]) => (
                <tr key={part}>
                  <td>{name}</td>
                  <td className="num">{value(measures)}</td>
                  <td className="num">{clear.parts[part]}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>{CLARITY_SCORE}</td>
                <td className="num">{clear.score.toFixed(1)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="small">
            {clarityWeightsLine(CLARITY_WEIGHTS.grade, CLARITY_WEIGHTS.definedTerms)} {CLARITY_NOT_SCORED} {CLARITY_NOT_RANKED} <Link href="/method#clarity">How we score</Link>
          </p>
        </section>
      )}

      <section className="sec">
        <h2>About this reading</h2>
        <dl className="facts">
          <dt>Read on</dt>
          <dd>{readOn}</dd>
          <dt>Document dated</dt>
          <dd>{doc.own_date ? tidyDate(doc.own_date) : "No date given"}</dd>
          <dt>Length</dt>
          <dd>{Number(doc.word_count).toLocaleString("en-GB")} words</dd>
          <dt>Checked by us</dt>
          <dd>{doc.checked_at ? longDate(doc.checked_at.slice(0, 10)) : "No"}</dd>
        </dl>
        <p className="small">
          This is a reading, not legal advice. <Link href="/method">How we score</Link>
        </p>
      </section>
    </>
  );
}

// A document held as not a main one: its findings and quotes only. No score, place, median, marks, eight-point strip
// or "Not found" rows, since such a document is not meant to cover most of the eight points. No share row.
async function subPage(d: Record<string, unknown>, own?: "addOn" | "publicBody") {
  const company = String(d.company);
  const type = d.doc_type as DocType;
  const url = String(d.url);
  const points = (d.points as { n: number; label: Label; finding: string; quotes: Quote[] }[]).filter((p) => p.label !== "X").sort((a, b) => a.n - b.n);
  const main = await mainOf(company);
  const readAt = String(d.read_at);
  const readOn = new Date(readAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const checkedAt = d.checked_at ? String(d.checked_at) : null;
  // An admin sees why the system held it, and can show it from here (26 Dec 2026): a pasted reading that came out
  // held seemed to vanish, as it is in no table and only in a closed list on /admin.
  const viewer = await getViewer();
  const held = viewer?.isAdmin
    ? (await serverClient().from("documents").select("id, slug, kind, kind_by, kind_quote, held_from").eq("slug", String(d.slug)).maybeSingle()).data
    : null;
  return (
    <>
      {held && heldBySystem(held) && (
        <div className="admin-held">
          <p className="problem">
            {ADMIN_HELD_HERE} {ADMIN_HELD_KIND.kinds[held.kind as (typeof SUB_KINDS)[number]]}
          </p>
          {held.kind_quote && <q>{held.kind_quote}</q>}
          {held.held_from && (
            <form action={showAnyway}>
              <input type="hidden" name="id" value={held.id} />
              <input type="hidden" name="back" value={`/d/${held.slug}`} />
              <PendingButton label={ADMIN_HELD_KIND.show} busy={BUSY.save} className="btn" />
            </form>
          )}
        </div>
      )}
      <p className="back">
        <Link href={main ? `/d/${main}` : "/"} aria-label="Back" className="arrow">
          ←
        </Link>
      </p>
      <header className="doc-head">
        <h1>{company}</h1>
        <p className="kind">
          <a href={sourceHref(url)} rel="noopener nofollow" target="_blank">
            {docName({ company, title: d.title as string | null, doc_type: type })}
          </a>
        </p>
        <p className="dates ai-line">
          {READING_AI} {checkLine(checkedAt ? longDate(checkedAt.slice(0, 10)) : null) ?? NOT_CHECKED}
        </p>
        {!own && (
          <p className="dates sub-line">
            {SUB_DOCS.line[0]} {SUB_DOCS.line[1]}
          </p>
        )}
        <p className="dates">
          Think we got something wrong? Tell us at{" "}
          <a href="mailto:support@termsrank.com">support@termsrank.com</a>. Quote the section and we will check.
        </p>
      </header>
      {/* The person who added a held document: why it isn't on the rankings, boxed where the score would sit. */}
      {own && (
        <div className="held-box">
          <p>{(own === "addOn" ? AFTER_LINK.heldOwn.addOn(company) : AFTER_LINK.heldOwn.publicBody).join(" ")}</p>
          {own === "addOn" && main && (
            <p>
              <Link href={`/d/${main}`}>{AFTER_LINK.heldOwn.seeMain(company)}</Link>
            </p>
          )}
        </div>
      )}
      <hr className="reading-rule" />
      {points.length > 0 && (
        <>
          <h2 className="ask">{SUB_DOCS.points}</h2>
          <section className="points sub">
            {points.map((p, i) => (
              <details key={p.n} open={i === 0}>
                <summary>
                  <span className="n">{p.n}</span>
                  <span className="q">
                    {POINTS[p.n - 1].q}
                    <small>{p.finding}</small>
                  </span>
                  <span className="l">{labelWords(p.label, p.n)}</span>
                </summary>
                <div className="body">
                  {p.quotes.length === 0 && <p className="small">{p.label === "U" ? UNSTEADY : "No quote for this point."}</p>}
                  <div className="quotes">
                    {p.quotes.map((q, j) => (
                      <blockquote key={j}>
                        <mark>{q.text}</mark>
                        <cite>
                          {q.section && `${q.section} · `}
                          <a href={fragment(url, q.text)} target="_blank" rel="noopener nofollow">
                            See it in the document
                          </a>
                        </cite>
                      </blockquote>
                    ))}
                  </div>
                </div>
              </details>
            ))}
          </section>
        </>
      )}
      <section className="sec">
        <h2>About this reading</h2>
        <dl className="facts">
          <dt>Read on</dt>
          <dd>{readOn}</dd>
          <dt>Document dated</dt>
          <dd>{d.own_date ? tidyDate(String(d.own_date)) : "No date given"}</dd>
          <dt>Length</dt>
          <dd>{Number(d.word_count).toLocaleString("en-GB")} words</dd>
          <dt>Checked by us</dt>
          <dd>{checkedAt ? longDate(checkedAt.slice(0, 10)) : "No"}</dd>
        </dl>
        <p className="small">
          This is a reading, not legal advice. <Link href="/method">How we score</Link>
        </p>
      </section>
    </>
  );
}

// One row for each part of clarity: its name on the method page, and the measure in this document.
const SUMS: [ClarityPart, string, (m: ClarityMeasures) => string][] = [
  ["grade", "Reading grade", (m) => m.grade.toFixed(1)],
  ["meanSentenceWords", "Sentence length", (m) => `${m.meanSentenceWords.toFixed(1)} words`],
  ["minutesToRead", "Length", (m) => `${m.minutesToRead.toFixed(1)} min`],
  ["headingsPer1000", "Headings", (m) => `${m.headingsPer1000.toFixed(1)} per 1,000 words`],
  ["definedTerms", "Defined terms", (m) => m.definedTerms.toLocaleString("en-GB")],
];

// The measures behind a document's clarity. A reading made before they were kept is measured once from the text we
// hold, and the result kept. No AI is used.
// A link still being read, or one that failed. Only the person who added it may paste its text.
async function progress(
  doc: { id: string; slug: string; url: string; status: string; error: string | null; created_by: string | null; paste_count: number; site_refused?: boolean | null; ai_used?: boolean | null },
  problem: unknown,
) {
  const failed = doc.status === "failed";
  const waiting = isWaiting(doc);
  // Who is looking: the person who added a link may paste it when it fails, and may leave it running (30 Dec 2026).
  const viewer = await getViewer();
  const mine = !!viewer && viewer.id === doc.created_by;
  const member = !!viewer && !viewer.isAdmin;
  // Anyone signed in may paste a page whose site blocks our reader: the block is on our reader, not on people (the PO,
  // 22 Dec 2026). Any other failed link is pasted only by the person who added it.
  // A site that reserves its text from machine reading is never pasted (the PO, 23 Dec 2026).
  const closed = failed && member && readingsOn()
    ? pasteClosed({ reserves: reservesText(doc), neverRead: leftOut(doc.url), tries: doc.paste_count, maxTries: PASTE_TRIES, mine, siteRefused: !!doc.site_refused })
    : null;
  const own = failed && member && readingsOn() && !closed;
  const adminPaste = failed && !!viewer?.isAdmin && readingsOn() && !reservesText(doc);
  const why = failed ? failureWords(doc.error) : null;
  // A page our reader could not get in to counts its lookups, which order the list of such sites (the PO, 23 Dec 2026).
  // Only the document and the day are kept, never who looked.
  if (failed && doc.site_refused) {
    const h = await headers();
    if (countsAsView(h, viewer, { awaiting_check: false }) && firstOpening(h, doc.id)) after(() => countView(doc.id));
  }
  const words = waiting ? AFTER_LINK.waiting : AFTER_LINK.reading;
  const panel = (
    <div className="waiting">
      {!failed && <Live />}
      {/* A reading that waits for the AI's spending limit says so, rather than seem stuck (26 Dec 2026). */}
      <h1>{failed ? AFTER_LINK.failed.title : words.title}</h1>
      {!failed && <div className="pulse" />}
      {failed ? (
        <>
          {/* The page itself, to open and copy from (the PO, 23 Dec 2026), as a caption under the title (29 Dec). */}
          <p className="small caption">
            <a href={doc.url} target="_blank" rel="noopener nofollow">
              {doc.url}
            </a>
          </p>
          {/* One paragraph, not loose lines (the PO, 29 Dec 2026): what happened and what to do, then the thanks, which
              comes only where the AI never answered (the PO, 27 Dec 2026). */}
          {(() => {
            const said = failedParagraph(why!.lines, { thanks: mine && member && !doc.ai_used, pasteFollows: own || adminPaste });
            return said && <p>{said}</p>;
          })()}
        </>
      ) : (
        <>
          <Lines lines={words.lines} />
          <p className="small">
            <a href={doc.url} target="_blank" rel="noopener nofollow">
              {shortUrl(doc.url)}
            </a>
          </p>
          {/* The reading screen shrinks into the corner box (the PO, 30 Dec 2026). Only the person who added the link
              sees the box, so only they get the button. */}
          {mine && (
            <div className="carry-on">
              <Link className="btn" href="/">
                {CARRY_ON.button}
              </Link>
            </div>
          )}
        </>
      )}
      {/* Signed out, where anyone signed in may paste this page: say why, and so (the site walkthrough, 28 Dec 2026). */}
      {failed && !viewer && why!.paste && doc.site_refused && !reservesText(doc) && readingsOn() && (
        <p>{[...AFTER_LINK.failed.footer, ...AFTER_LINK.failed.signInPaste].join(" ")}</p>
      )}
      {/* An admin pastes here too, with no detour through /admin (the PO, 23 Dec 2026). The same action, so the way
          the text was got is still kept. Never for a site that reserves its text. */}
      {adminPaste && (
        <form action={readPasted} className="paste" id="paste">
          <h2>{PASTE_OWN.heading}</h2>
          {/* Copy from the address above, so the reading is of that page (26 Dec 2026). Why pasting helps opens it. */}
          <p>
            {AFTER_LINK.failed.footer.join(" ")} {PASTE_OWN.how}
          </p>
          {typeof problem === "string" && Object.hasOwn(ADMIN_PROBLEMS, problem) && (
            <p className="problem" role="alert">
              {ADMIN_PROBLEMS[problem]}
            </p>
          )}
          <input type="hidden" name="url" value={doc.url} />
          <input type="hidden" name="back" value={`/d/${doc.slug}`} />
          <textarea name="text" rows={10} required aria-label={PASTE_OWN.label} />
          <label className="paste-how">
            {PASTE_HOW.label}
            <select name="how" required defaultValue="">
              <option value="" disabled>
                {PASTE_HOW.choose}
              </option>
              {Object.entries(PASTE_HOW.ways).map(([v, words]) => (
                <option key={v} value={v}>
                  {words}
                </option>
              ))}
            </select>
          </label>
          <p>
            <PendingButton label={PASTE_OWN.button} busy={BUSY.read} />
          </p>
        </form>
      )}
      {/* Why a member cannot paste here, so the page is never a silent dead end (the PO, 27 Dec 2026). */}
      {closed && (
        <div className="problem" role="status">
          <Lines lines={closed} />
        </div>
      )}
      {own && (
        <form action={pasteOwn} className="paste" id="paste">
          <h2>{PASTE_OWN.heading}</h2>
          {/* Why pasting helps, then how (29 Dec 2026). */}
          <p>
            {AFTER_LINK.failed.footer.join(" ")} {PASTE_OWN.how} {PASTE_OWN.who}
          </p>
          {typeof problem === "string" && Object.hasOwn(PASTE_PROBLEMS, problem) && (
            <div className="problem" role="alert">
              <Lines lines={PASTE_PROBLEMS[problem]} />
            </div>
          )}
          <input type="hidden" name="id" value={doc.id} />
          <textarea name="text" rows={10} required aria-label={PASTE_OWN.label} />
          <p>
            <PendingButton label={PASTE_OWN.button} busy={BUSY.read} />
          </p>
        </form>
      )}
      {failed && (
        <p className="back">
          <Link href="/">{AFTER_LINK.back}</Link>
        </p>
      )}
    </div>
  );
  // Minimise this screen shrinks it into its corner box: the two share a name, and the browser moves one into the
  // other (the PO, 31 Dec 2026). A failed reading has no box, so it has no name.
  return failed ? panel : (
    <ViewTransition name={readingName(doc.slug)} share="morph" default="none">
      {panel}
    </ViewTransition>
  );
}

// Signed words come as lines: each its own paragraph on screen.
function Lines({ lines }: { lines: readonly string[] }) {
  return (
    <>
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </>
  );
}

async function measuresOf(doc: { id: string; clarity_measures?: unknown }) {
  if (isMeasures(doc.clarity_measures)) return doc.clarity_measures;
  const db = serverClient();
  const { data } = await db.from("document_texts").select("body").eq("document_id", doc.id).maybeSingle();
  if (!data?.body) return null;
  const measures = measure(data.body);
  after(async () => {
    await db.from("documents").update({ clarity_measures: measures, clarity: Math.round(clarity(measures).score) }).eq("id", doc.id);
  });
  return measures;
}

// What the public sees for a document we do not show.
// Gambling and Adult, for someone signed in who has not ticked 18 or over. The link opens the tick.
function Over18Notice() {
  return (
    <div className="waiting">
      <p>
        {OVER_18.gate[0]}
        <Link href="/account#see">{OVER_18.gate[1]}</Link>
        {OVER_18.gate[2]}
      </p>
      <p className="back">
        <Link href="/">{AFTER_LINK.back}</Link>
      </p>
    </div>
  );
}

function Notice({ lines, signIn, children }: { lines: readonly string[]; signIn?: boolean; children?: React.ReactNode }) {
  return (
    <div className="waiting">
      <Lines lines={lines} />
      {children}
      {signIn && (
        <p>
          <Link href="/sign-in">Sign in</Link>
        </p>
      )}
      {/* Words, not a lone arrow (the PO, 27 Dec 2026). */}
      <p className="back">
        <Link href="/">{AFTER_LINK.back}</Link>
      </p>
    </div>
  );
}

// A held document, for anyone but the person who added it: why it is not on the main site, and its company's main
// terms where the public may read them.
async function heldNotice(as: "addOn" | "publicBody", company: string | null) {
  const main = as === "addOn" && company ? await mainOf(company) : null;
  return (
    <Notice lines={AFTER_LINK.heldOthers[as]}>
      {main && (
        <p>
          <Link href={`/d/${main}`}>{AFTER_LINK.heldOthers.seeMain(company!)}</Link>
        </p>
      )}
    </Notice>
  );
}

// Why a reading waits for our check, as a heading and one paragraph (28 Dec 2026): read from pasted text, or a linked
// page we want to be sure of. The thanks only to the member who added it.
function NotPublished({ pasted, own }: { pasted: boolean; own?: boolean }) {
  const n = AFTER_LINK.notPublished;
  return (
    <>
      <p>
        <strong>{n.heading}</strong>
      </p>
      <p>{[...(pasted ? n.pasted : n.link), ...(own ? n.own : [])].join(" ")}</p>
    </>
  );
}
async function pastedFor(id: string) {
  const { data } = await serverClient().from("documents").select("paste_count").eq("id", id).maybeSingle();
  return (data?.paste_count ?? 0) > 0;
}

