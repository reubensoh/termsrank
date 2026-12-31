import { Fragment, type CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_GRAPH } from "@/lib/share";
import { Carousel } from "./_ui/carousel";
import { IndustryPages } from "./_ui/industry-pages";
import { DenyCards, type DenyCard } from "./_ui/deny-cards";
import { SearchForm } from "./_ui/search-form";
import { BoardRows, type BoardRow } from "./_ui/board-rows";
import { CompanyRows, type CompanyBoardRow, type CompanyDocRow } from "./_ui/company-rows";
import {
  AUDIENCES,
  byName,
  KINDS,
  docName,
  kindWords,
  shownScore,
  loadLeague,
  medianOf,
  MIN_FOR_MEDIAN,
  medianFrom,
  ordinal,
  industryOf,
  PAGE,
  isMain,
  placeAll,
  readView,
  visibleRows,
  type LeagueKey,
  type IndustryView,
  readIndustryView,
  type Order,
  type Placed,
  type View,
} from "@/lib/league";
import { longDate } from "@/lib/dates";
import { ADMIN_INDUSTRIES, seesAdult } from "@/lib/industries";
import { forHome, loadNotRead, reservesText, shownTo, type NotReadDoc, type NotReadReason } from "@/lib/not-read";
import { brandOf, siteOf } from "@/lib/sites";
import { withNext } from "@/lib/signup";
import { flagsOf } from "@/lib/region-address";
import { companyBoard, heldKeys, loadMixed, type CompanyRow } from "@/lib/companies";
import { matchesAll } from "@/lib/search-match";
import { readingsOn } from "@/lib/readings-switch";
import { freeReadingsLeft } from "@/lib/allowance";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { trending, TRENDING_SHOWN } from "@/lib/trending";
import { applies, POINTS, type Label } from "@/lib/questions";
import {
  LEAGUE_EMPTY,
  SKIP,
  searchNone,
  SEARCH_UNRANKED,
  SHARE_TITLE,
  AUDIENCE_WORDS,
  appliesLine,
  scoredOn,
  barLabel,
  SCORE_HEAD,
  COMPANY_BOARD,
  COMING_SOON,
  freeLeft,
  GAMBLING_SCOPE,
  HOME_HEADLINE,
  HOME_SUBHEAD,
  HOW_WE_SCORE,
  jointPlace,
  KIND_PLURAL,
  leagueHeading,
  leagueSummary,
  industryEmpty,
  NOT_READ_OFF,
  RECENTLY_READ,
  LIST_AI,
  CARD_TOO_FEW,
  MOST_READ,
  SHOW_FEWER,
  SHOW_MORE,
  startsOn,
  TABLE_CAPTION,
  TABLE_CAPTION_LOW,
  TABLE_CAPTION_CLEAR,
  CLARITY_COLUMN,
  UNDER_TABLE,
  withRegion,
  NOT_READ,
  NOT_READ_HOME,
  AFTER_LINK,
} from "@/lib/copy";

export const maxDuration = 300;

// A shared link to the home page shows its own headline. Other pages keep their own titles.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...OPEN_GRAPH, title: SHARE_TITLE },
  twitter: { card: "summary_large_image", title: SHARE_TITLE },
};

const RECENT = 12; // cards in "Recently read"

// Signed by the PO, 27 Dec 2026: what the home page says after a link, each entry its own line (AFTER_LINK.home).
const PROBLEMS: Record<string, readonly string[]> = AFTER_LINK.home;

type Doc = Awaited<ReturnType<typeof loadLeague>>["docs"][number];
type Row = Placed<Doc> & { median: number | null };

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const { q, problem, i } = params;
  const view = readView(params);
  const iview = readIndustryView(params);
  // The table, and how many free readings a signed-in person has left under the box that spends them, at once.
  // The most read list is a nicety: if its counts cannot be read, the page shows without it.
  const [{ docs, upcoming, leagues }, viewer, viewed, refused, mixed] = await Promise.all([
    loadLeague(),
    // Read as signed out if it cannot be read: the safe default, which shows no 18+ reading and no paste link.
    getViewer().catch(() => null),
    trending().catch(() => []),
    // Last on the page and a nicety: if it cannot be read, the page shows without it.
    Promise.resolve()
      .then(() => loadNotRead(serverClient(), { lookups: true }))
      .catch(() => []),
    // Which companies have Gambling or Adult documents beside ordinary ones, read with the server key so the public key
    // never learns it. If it cannot be read, the company board does not show, and the documents board does.
    Promise.resolve()
      .then(() => loadMixed(serverClient()))
      .catch(() => null),
  ]);
  const left = readingsOn() && viewer ? await freeReadingsLeft(serverClient(), viewer) : null;
  const notRead = forHome(refused, seesAdult(viewer));
  // Only documents this visitor may see: published, ranked or not, and in force. Gambling and Adult are among them only
  // for someone who ticked 18 or over, and then everywhere, Recently read and Trending too (the PO, 23 Dec 2026).
  const mostRead = viewed.flatMap((v) => docs.filter((d) => d.id === v.id)).slice(0, TRENDING_SHOWN);
  const key: LeagueKey = `${view.audience}-${view.kind}`;
  const league = leagues[key];
  const term = typeof q === "string" ? q.trim().toLowerCase() : "";

  // Addresses keep the league, and the industry section's own league; anything left at its default stays out of the link.
  const href = (over: Partial<View> & { i?: string; iview?: IndustryView }) => {
    const v = { ...view, show: PAGE, order: "desc" as const, ...over };
    const iv = over.iview ?? iview;
    const out = new URLSearchParams();
    if (v.audience !== "consumer") out.set("for", v.audience);
    if (v.kind !== "terms") out.set("kind", v.kind);
    if (iv.audience !== "consumer") out.set("ifor", iv.audience);
    if (iv.kind !== "terms") out.set("ikind", iv.kind);
    if (over.i) out.set("i", over.i);
    if (v.order !== "desc") out.set("order", v.order);
    if (v.by !== "companies") out.set("by", v.by);
    if (v.show > PAGE) out.set("show", String(v.show));
    const s = out.toString();
    return s ? `/?${s}` : "/";
  };

  // An industry table carries its own places and median, inside the chosen league.
  // Industries are grouped as lib/league.ts industryOf says; the filter matches the same way.
  // Only a name we know, so an address cannot put its own words in a heading.
  const industry = typeof i === "string" && ((ADMIN_INDUSTRIES as readonly string[]).includes(i) || docs.some((d) => industryOf(d) === i)) ? i : "";
  const inIndustry = industry ? placeAll(league.rows.filter((d) => industryOf(d) === industry)) : league.rows;
  const industryMedian = medianFrom(inIndustry);
  const median = industry ? industryMedian : league.median;
  const { rows, more } = visibleRows({ key, rows: inIndustry, median }, view);

  // The company board (the PO, 31 Dec 2026): the default, unless the address asks for documents or an industry. A
  // company with Gambling or Adult documents beside ordinary ones waits for a person's look before it shows to someone
  // who may not see them. With the looks unread, there is no company board.
  const adult = seesAdult(viewer);
  const held = adult ? new Set<string>() : mixed ? heldKeys(mixed) : null;
  const companies = view.by === "companies" && !industry && held !== null;
  const companyRows = companies ? companyBoard(docs, view.audience, held!) : [];
  // The median of the companies' averages, from 5 companies, as a table's median is from 5 documents.
  const companyMedian = companyRows.length >= MIN_FOR_MEDIAN ? medianOf(companyRows.map((c) => c.score.value)) : null;
  const shownCompanies = visibleRows({ key, rows: companyRows, median: companyMedian }, view);

  // Search looks across every league. Each result keeps its own league's place and median.
  const matches = (d: { company: string; title: string | null; industry: string | null; applies_to?: string | null; url?: string | null }) =>
    matchesAll(term, [d.company, d.title, d.industry, d.applies_to, d.url]);
  const found: Row[] = term
    ? Object.values(leagues)
        .flatMap((l) => l.rows.map((d) => ({ ...d, median: l.median })))
        .filter(matches)
        .sort((a, b) => b.score.value - a.score.value || byName(a, b))
    : [];

  // A search finds extra documents we read that answer too few points to rank, by name and with no number (28 Dec 2026), so
  // a search for one never says "Not read yet" and invites a second reading.
  // Extra documents only: a main document left unranked is not short of points for the same reason.
  const unranked = term ? docs.filter((d) => !isMain(d) && !d.score.ranked && matches(d)).sort(byName) : [];

  // A search finds the sites that blocked our reader too, with their paste link (the PO, 23 Dec 2026): a name search
  // that only said "Not read yet" hid a page waiting for a human reader. Every entry this visitor may see, old or new.
  const denied = term ? shownTo(refused, seesAdult(viewer)).filter((d) => matchesAll(term, [brandOf(d.url, d.company), siteOf(d.url), d.url])) : [];

  // A search finds documents not yet in force too, in their own row. The table's filters never touch this list.
  const soon = term ? upcoming.filter(matches) : upcoming;

  // Mini leagues: top three per industry in the industry section's own league, biggest industries first. The table's
  // switches never change it (the PO, 23 Dec 2026).
  const iLeague = leagues[`${iview.audience}-${iview.kind}` as LeagueKey];
  const groups = new Map<string, typeof iLeague.rows>();
  for (const d of iLeague.rows) groups.set(industryOf(d), [...(groups.get(industryOf(d)) ?? []), d]);
  const minis = [...groups.entries()].filter(([, list]) => list.length >= 3).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  // An audience shows in the industry switch only once one of its industries has three ranked documents, in terms or
  // privacy policies; the one chosen always shows (the site walkthrough, 28 Dec 2026). An empty choice is a promise
  // we can't keep yet.
  const hasThree = (key: LeagueKey) => {
    const n = new Map<string, number>();
    for (const d of leagues[key].rows) n.set(industryOf(d), (n.get(industryOf(d)) ?? 0) + 1);
    return [...n.values()].some((c) => c >= 3);
  };
  const iAudiences = AUDIENCES.filter((a) => a === iview.audience || KINDS.some((k) => hasThree(`${a}-${k}` as LeagueKey)));


  // Who may paste from the short list: anyone signed in with a reading to spend, while readings are on. Admins have no
  // limit. Someone with none left sees that instead of the links.
  const member = !!viewer && !viewer.isAdmin;
  const canPaste = readingsOn() && !!viewer && (viewer.isAdmin || (left ?? 0) > 0);
  const pasteLine = readingsOn() && member ? ((left ?? 0) > 0 ? NOT_READ_HOME.cost : NOT_READ_HOME.none) : null;
  // A visitor gets each site's link too, through sign up. The lookups column waits until a site has been looked up.
  const linked = canPaste || (!viewer && readingsOn());
  // Each card: the brand, the document, why it is listed, the page, and the paste link where this visitor may paste.
  // A site that reserves its text is never offered for pasting (the PO, 23 Dec 2026). A visitor's link goes through
  // sign up, which brings them back to the site's page.
  const cardsOf = (rows: NotReadDoc[]): DenyCard[] =>
    rows.map((d) => ({
      id: d.id,
      brand: brandOf(d.url, d.company),
      kind: kindWords(d.doc_type),
      why: NOT_READ_HOME.why[d.refusal_reason as NotReadReason] ?? "",
      url: d.url,
      paste: linked && !reservesText(d) ? (canPaste ? `/d/${d.slug}#paste` : withNext("/sign-up", `/d/${d.slug}`)) : null,
    }));
  const cardWords = { ...NOT_READ_HOME.card, paste: NOT_READ.paste };


  return (
    <>
      {/* Keyboard users jump past the hero and the carousels (the site walkthrough, 28 Dec 2026). */}
      {!term && (
        <a className="skip" href="#leaderboard">
          {SKIP}
        </a>
      )}
      <section className="hero">
        <h1>{HOME_HEADLINE}</h1>
        <p>{HOME_SUBHEAD}</p>
        <SearchForm q={typeof q === "string" ? q : ""} />
        {typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) && (
          <div className="problem">
            {PROBLEMS[problem].map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        {left !== null && problem !== "limit" && <p className="small">{freeLeft(left)}</p>}
        {/* Once on the page, before its first list: the scores below come from AI readings (28 Dec 2026). */}
        <p className="ai-list">
          <Link href="/method">{LIST_AI}</Link>
        </p>
      </section>

      {!term && docs.length > 0 && (
        <section className="sec">
          <h2>{RECENTLY_READ}</h2>
          <Carousel label={RECENTLY_READ}>
            {docs.slice(0, RECENT).map((d) => (
              <Link key={d.id} href={`/d/${d.slug}`}>
                <b>{d.company}</b>
                <i>{withRegion(docName(d), d.applies_to)}</i>
                {shownScore(d) != null ? <strong className="num">{shownScore(d)}</strong> : <span className="few">{CARD_TOO_FEW}</span>}
              </Link>
            ))}
          </Carousel>
        </section>
      )}

      {term && found.length === 0 && denied.length === 0 && soon.length > 0 ? null : term ? (
        <section className="sec">
          <h2>{`Results for “${q}”`}</h2>
          {found.length > 0 && <Board rows={found} median={null} order="desc" withLeague />}
          {unranked.length > 0 && (
            <div className="unranked-found">
              <p className="small">{SEARCH_UNRANKED}</p>
              <ul className="subdocs">
                {unranked.map((d) => (
                  <li key={d.id}>
                    <Link href={`/d/${d.slug}`}>{d.company}</Link>
                    <small>{docName(d)}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {found.length === 0 && unranked.length === 0 && denied.length === 0 && <>{(readingsOn() ? searchNone(String(q)) : [NOT_READ_OFF]).map((l) => <p key={l}>{l}</p>)}</>}
          {denied.length > 0 && (
            <div className="deny-found" id="not-read-found">
              <h3>{NOT_READ_HOME.heading}</h3>
              <p>{viewer ? NOT_READ_HOME.member.join(" ") : NOT_READ_HOME.visitor.join(" ")}</p>
              <DenyCards label={NOT_READ_HOME.heading} cards={cardsOf(denied)} words={cardWords} />
            </div>
          )}
        </section>
      ) : (
        <section className="sec" id="leaderboard" tabIndex={-1}>
          {/* No prefetch: a page loaded ahead is kept for minutes, so a switch could show an older leaderboard and
              Recently read than the page it came from (the PO, 31 Dec 2026). Each switch asks for the page as it is. */}
          <div className="switches">
            <p>
              {AUDIENCES.map((a, n) => (
                <Fragment key={a}>
                  {n > 0 && <Slash />}
                  <Link href={href({ audience: a })} scroll={false} aria-current={a === view.audience ? "true" : undefined}>
                    {AUDIENCE_WORDS[a]}
                  </Link>
                </Fragment>
              ))}
            </p>
            {/* A company row holds both kinds, so the kind switch is for the documents board only. */}
            {!companies && (
              <p>
                {KINDS.map((k, n) => (
                  <Fragment key={k}>
                    {n > 0 && <Slash />}
                    <Link href={href({ kind: k })} scroll={false} aria-current={k === view.kind ? "true" : undefined}>
                      {KIND_PLURAL[k]}
                    </Link>
                  </Fragment>
                ))}
              </p>
            )}
          </div>
          {companies ? (
            <>
              <h2>
                {COMPANY_BOARD.heading}
                <span>{companyMedian != null ? COMPANY_BOARD.summary(companyMedian, companyRows.length) : COMPANY_BOARD.count(companyRows.length)}</span>
              </h2>
              {companyRows.length === 0 && <>{(readingsOn() ? LEAGUE_EMPTY : [NOT_READ_OFF]).map((l) => <p key={l}>{l}</p>)}</>}
              {companyRows.length > 0 && (
                <CompanyTable
                  rows={shownCompanies.rows}
                  order={view.order}
                  median={companyMedian}
                  sortHref={href({ order: view.order === "desc" ? "asc" : "desc", show: view.show })}
                  clearHref={href({ order: "clear", show: view.show })}
                />
              )}
            </>
          ) : (
            <>
            {/* The count is the median's own: main documents only, as /method says (29 Dec 2026). */}
            <h2>
              {industry ? `${industry} league` : leagueHeading(key)}
              <span>
                {industry && <Link href={href({})} scroll={false}>All industries</Link>}
                {industry && median != null && " · "}
                {median != null && leagueSummary(median, inIndustry.filter(isMain).length)}
              </span>
            </h2>
            {industry === "Gambling" && <p className="small">{GAMBLING_SCOPE}</p>}
            {rows.length === 0 && <>{(readingsOn() ? LEAGUE_EMPTY : [NOT_READ_OFF]).map((l) => <p key={l}>{l}</p>)}</>}
            {rows.length > 0 && (
              <Board
                rows={rows.map((d) => ({ ...d, median }))}
                median={median}
                order={view.order}
                sortHref={href({ order: view.order === "desc" ? "asc" : "desc", show: view.show, i: industry || undefined })}
                clearHref={href({ order: "clear", show: view.show, i: industry || undefined })}
              />
            )}
            </>
          )}
          {((companies ? shownCompanies.more : more) || view.show > PAGE) && (
            <p className="more">
              {(companies ? shownCompanies.more : more) && (
                <Link href={href({ order: view.order, show: view.show + PAGE, i: industry || undefined })} scroll={false}>
                  {SHOW_MORE}
                </Link>
              )}
              {/* Back to the first 20, at the top of the leaderboard, as the page gets much shorter (the PO, 30 Dec 2026). */}
              {view.show > PAGE && <Link href={`${href({ order: view.order, i: industry || undefined })}#leaderboard`}>{SHOW_FEWER}</Link>}
            </p>
          )}
          <p className="small">
            {/* The PO, 1 Jan 2027: the company board's basis line sits in the footnote, not above the board. */}
            {companies && `${COMPANY_BOARD.note} `}
            {UNDER_TABLE} <Link href={companies ? "/method#companies" : "/method"}>{HOW_WE_SCORE}</Link>
          </p>
        </section>
      )}

      {!term && mostRead.length > 0 && (
        <section className="sec">
          <h2>{MOST_READ}</h2>
          <Carousel label={MOST_READ}>
            {mostRead.map((d) => (
              <Link key={d.id} href={`/d/${d.slug}`}>
                <b>{d.company}</b>
                <i>{withRegion(docName(d), d.applies_to)}</i>
                {shownScore(d) != null ? <strong className="num">{shownScore(d)}</strong> : <span className="few">{CARD_TOO_FEW}</span>}
              </Link>
            ))}
          </Carousel>
        </section>
      )}

      {soon.length > 0 && (
        <section className="sec">
          <h2>{COMING_SOON}</h2>
          <Carousel label={COMING_SOON}>
            {soon.map((d) => (
              <Link key={d.id} href={`/d/${d.slug}`}>
                <b>{d.company}</b>
                <i>{withRegion(docName(d), d.applies_to)}</i>
                <span className="from">{startsOn(longDate(d.effective_on!))}</span>
                {shownScore(d) != null ? <strong className="num">{shownScore(d)}</strong> : <span className="few">{CARD_TOO_FEW}</span>}
              </Link>
            ))}
          </Carousel>
        </section>
      )}

      {/* The section and its switches stay when a choice has no industry to show, with a line saying so, so the page
          never jumps (the art director, 26 Dec 2026). */}
      {!term && (
        <section className="sec" id="industries">
          <div className="switches">
            {/* One audience is no choice: the line shows only when there are two (29 Dec 2026). */}
            {iAudiences.length > 1 && (
              <p>
                {iAudiences.map((a, n) => (
                  <Fragment key={a}>
                    {n > 0 && <Slash />}
                    <Link href={href({ order: view.order, show: view.show, i: industry || undefined, iview: { ...iview, audience: a } })} scroll={false} aria-current={a === iview.audience ? "true" : undefined}>
                      {AUDIENCE_WORDS[a]}
                    </Link>
                  </Fragment>
                ))}
              </p>
            )}
            <p>
              {KINDS.map((k, n) => (
                <Fragment key={k}>
                  {n > 0 && <Slash />}
                  <Link href={href({ order: view.order, show: view.show, i: industry || undefined, iview: { ...iview, kind: k } })} scroll={false} aria-current={k === iview.kind ? "true" : undefined}>
                    {KIND_PLURAL[k]}
                  </Link>
                </Fragment>
              ))}
            </p>
          </div>
          <h2>
            By industry
            {/* No "Top three in each": three rows say it already (the art director, 26 Dec 2026). */}
          </h2>
          {minis.length === 0 && <p className="industry-empty">{industryEmpty(`${iview.audience}-${iview.kind}` as LeagueKey)}</p>}
          <IndustryPages key={`${iview.audience}-${iview.kind}`}>
            {minis.map(([name, list]) => (
              <div className="mini" key={name}>
                <h3>
                  <Link href={href({ audience: iview.audience, kind: iview.kind, i: name })}>{name}</Link>
                  <span>
                    {list.length} ranked
                    {medianFrom(list) != null && ` · median ${medianFrom(list)!.toFixed(1)}`}
                  </span>
                </h3>
                <ol>
                  {placeAll(list).slice(0, 3).map((d) => (
                    <li key={d.id}>
                      <i className="num">
                        <Place rank={d.rank} shared={d.shared} />
                      </i>
                      <Link href={`/d/${d.slug}`}>
                        {d.company}
                        <small>{withRegion(docName(d), d.applies_to)}</small>
                      </Link>
                      <b className="num">{d.score.value.toFixed(1)}</b>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </IndustryPages>
        </section>
      )}

      {!term && notRead.rows.length > 0 && (
        <section className="sec not-read-home" id="not-read">
          {/* A section of its own, centred, with the join button above the cards, so it never sits below a long list
              (the PO and Grace, 24 Dec 2026). Most looked up first. */}
          <h2>{NOT_READ_HOME.heading}</h2>
          <p className="lede">{viewer ? NOT_READ_HOME.member.join(" ") : NOT_READ_HOME.visitor.join(" ")}</p>
          {!viewer && readingsOn() && (
            <Link className="btn join" href="/sign-up">
              {NOT_READ_HOME.join}
            </Link>
          )}
          {pasteLine && <p className="small">{pasteLine}</p>}
          <DenyCards label={NOT_READ_HOME.heading} cards={cardsOf(notRead.rows)} words={cardWords} />
          {notRead.total > notRead.rows.length && (
            <p className="all">
              <Link href="/not-read">{NOT_READ_HOME.all(notRead.total)}</Link>
            </p>
          )}
        </section>
      )}
    </>
  );
}

// Between two filters, so they read as one choice or the other.
const Slash = () => (
  <span className="slash" aria-hidden="true">
    /
  </span>
);

// One table. The median hairline runs down the column only when the whole table shares one median.
// A row's data for the table, with its eight points for the open row. A point the reading has no label for is not found.
function boardRow(d: Row, withLeague?: boolean): BoardRow {
  const points = (d.points ?? []) as { n: number; label: Label }[];
  return {
    id: d.id,
    slug: d.slug,
    company: d.company,
    // The row's flag says the place, so its line names the kind alone (the PO, 24 Dec 2026). A place with no flag keeps
    // its words.
    line: `${flagsOf(d.applies_to).length ? docName(d) : withRegion(docName(d), d.applies_to)}${withLeague ? ` · ${AUDIENCE_WORDS[d.service_kind === "business" ? "business" : "consumer"]}` : ""} · ${d.industry}`,
    rank: d.rank,
    shared: d.shared,
    joint: jointPlace(ordinal(d.rank)),
    score: d.score.value.toFixed(1),
    bar: barLabel(d.score.value),
    width: d.score.value,
    median: d.median,
    clarity: d.clarity != null ? d.clarity.toFixed(1) : "",
    scored: scoredOn(d.score.applying),
    region: d.applies_to ? appliesLine(d.applies_to) : null,
    flags: flagsOf(d.applies_to),
    points: POINTS.map(({ n }) => {
      const label = points.find((p) => p.n === n)?.label ?? "X";
      return { n, label, muted: !applies(d.doc_type, n, label) };
    }),
  };
}

function Board({
  rows,
  median,
  order,
  sortHref,
  clearHref,
  withLeague,
}: {
  rows: Row[];
  median: number | null;
  order: Order;
  sortHref?: string;
  clearHref?: string;
  withLeague?: boolean;
}) {
  const style = median != null ? ({ "--med": median / 100 } as CSSProperties) : undefined;
  const arrow = order === "asc" ? "▲" : "▼";
  return (
    <table className={median != null ? "board" : "board nomed"} style={style}>
      <caption className="sr">{order === "asc" ? TABLE_CAPTION_LOW : order === "clear" ? TABLE_CAPTION_CLEAR : TABLE_CAPTION}</caption>
      <thead>
        <tr>
          <th className="rank" scope="col">#</th>
          <th className="who" scope="col">Document</th>
          <th className="sc" scope="col" aria-sort={order === "clear" ? undefined : order === "asc" ? "ascending" : "descending"}>
            {sortHref ? (
              <Link href={sortHref} scroll={false} className="sort">
                {SCORE_HEAD} {order !== "clear" && <span aria-hidden="true">{arrow}</span>}
              </Link>
            ) : (
              SCORE_HEAD
            )}
          </th>
          <th className="cl" scope="col" aria-sort={order === "clear" ? "descending" : undefined}>
            {clearHref ? (
              <Link href={clearHref} scroll={false} className="sort">
                {CLARITY_COLUMN} {order === "clear" && <span aria-hidden="true">▼</span>}
              </Link>
            ) : (
              CLARITY_COLUMN
            )}
          </th>
          <th className="chev" aria-hidden="true" />
        </tr>
      </thead>
      <BoardRows rows={rows.map((d) => boardRow(d, withLeague))} />
    </table>
  );
}

// The company board's table: the same frame and median line as the documents board. Each company opens to its
// documents, each a row in the same columns, which opens to its eight points (the PO, 1 Jan 2027).
function CompanyTable({
  rows,
  order,
  median,
  sortHref,
  clearHref,
}: {
  rows: Placed<CompanyRow<Doc>>[];
  order: Order;
  median: number | null;
  sortHref: string;
  clearHref: string;
}) {
  const style = median != null ? ({ "--med": median / 100 } as CSSProperties) : undefined;
  const arrow = order === "asc" ? "▲" : "▼";
  const docRow = (c: Placed<CompanyRow<Doc>>, x: CompanyRow<Doc>["sets"][number], d: Doc): CompanyDocRow => {
    const points = (d.points ?? []) as { n: number; label: Label }[];
    // The product's name when it is not the company's own, so the company's name never shows twice.
    const own = x.product.trim().toLowerCase() === c.company.trim().toLowerCase();
    // A flag says the place, so the name is the kind alone, as on the documents board.
    const named = flagsOf(x.region).length ? docName(d) : withRegion(docName(d), x.region);
    return {
      id: d.id,
      slug: d.slug ?? "",
      name: own ? named : x.product,
      line: own ? "" : named,
      score: d.score.value.toFixed(1),
      bar: barLabel(d.score.value),
      width: d.score.value,
      clarity: d.clarity != null ? d.clarity.toFixed(1) : "",
      scored: scoredOn(d.score.applying),
      region: x.region ? appliesLine(x.region) : null,
      flags: flagsOf(x.region),
      points: POINTS.map(({ n }) => {
        const label = points.find((p) => p.n === n)?.label ?? "X";
        return { n, label, muted: !applies(d.doc_type, n, label) };
      }),
    };
  };
  const view = (c: Placed<CompanyRow<Doc>>): CompanyBoardRow => ({
    id: c.id,
    company: c.company,
    brands: c.brands.join(", "),
    // A company whose every document applies to a place shows those places' flags, as a document row does. One with a
    // version for everyone shows none (the PO, 1 Jan 2027).
    flags: c.sets.every((x) => flagsOf(x.region).length)
      ? [...new Map(c.sets.flatMap((x) => flagsOf(x.region)).map((f) => [f.code, f])).values()]
      : [],
    rank: c.rank,
    shared: c.shared,
    joint: jointPlace(ordinal(c.rank)),
    score: c.score.value.toFixed(1),
    bar: barLabel(c.score.value),
    width: c.score.value,
    median,
    clarity: c.clarity != null ? c.clarity.toFixed(1) : "",
    docs: c.sets.flatMap((x) => x.docs.map((d) => docRow(c, x, d))),
  });
  return (
    <table className={median != null ? "board companies" : "board nomed companies"} style={style}>
      <caption className="sr">{order === "asc" ? TABLE_CAPTION_LOW : order === "clear" ? TABLE_CAPTION_CLEAR : COMPANY_BOARD.caption}</caption>
      <thead>
        <tr>
          <th className="rank" scope="col">#</th>
          <th className="who" scope="col">{COMPANY_BOARD.head}</th>
          <th className="sc" scope="col" aria-sort={order === "clear" ? undefined : order === "asc" ? "ascending" : "descending"}>
            <Link href={sortHref} scroll={false} className="sort">
              {SCORE_HEAD} {order !== "clear" && <span aria-hidden="true">{arrow}</span>}
            </Link>
          </th>
          <th className="cl" scope="col" aria-sort={order === "clear" ? "descending" : undefined}>
            <Link href={clearHref} scroll={false} className="sort">
              {CLARITY_COLUMN} {order === "clear" && <span aria-hidden="true">▼</span>}
            </Link>
          </th>
          <th className="chev" aria-hidden="true" />
        </tr>
      </thead>
      <CompanyRows rows={rows.map(view)} />
    </table>
  );
}

// A place. A shared one shows "=" before the number, and screen readers hear "joint 10th".
function Place({ rank, shared }: { rank: number; shared: boolean }) {
  if (!shared) return <>{rank}</>;
  return (
    <>
      <span aria-hidden="true">
        <span className="eq">=</span>
        {rank}
      </span>
      <span className="sr">{jointPlace(ordinal(rank))}</span>
    </>
  );
}
