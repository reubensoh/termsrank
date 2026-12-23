import { Fragment, type CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_GRAPH } from "@/lib/share";
import { Carousel } from "./_ui/carousel";
import { SearchForm } from "./_ui/search-form";
import { BoardRows, type BoardRow } from "./_ui/board-rows";
import {
  AUDIENCES,
  byName,
  KINDS,
  kindWords,
  loadLeague,
  medianOf,
  MIN_FOR_MEDIAN,
  ordinal,
  PAGE,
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
import { siteOf } from "@/lib/sites";
import { withNext } from "@/lib/signup";
import { flagsOf } from "@/lib/region-address";
import { parentTable } from "@/lib/parents";
import { READINGS_OFF, readingsOn } from "@/lib/readings-switch";
import { freeReadingsLeft } from "@/lib/allowance";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { trending, TRENDING_SHOWN } from "@/lib/trending";
import { applies, POINTS, type Label } from "@/lib/questions";
import {
  SHARE_TITLE,
  AUDIENCE_WORDS,
  appliesLine,
  scoredOn,
  barLabel,
  BY_PARENT,
  BY_PARENT_NOTE,
  COMING_SOON,
  FREE_USED,
  FREE_STILL,
  freeLeft,
  SITE_FULL,
  GAMBLING_SCOPE,
  HOME_HEADLINE,
  HOME_SUBHEAD,
  HOW_WE_SCORE,
  jointPlace,
  KIND_PLURAL,
  leagueHeading,
  leagueSummary,
  NEXT_INDUSTRIES,
  NOT_READ_OFF,
  PREVIOUS_INDUSTRIES,
  RECENTLY_READ,
  MOST_READ,
  SHOW_MORE,
  startsOn,
  TABLE_CAPTION,
  TABLE_CAPTION_LOW,
  TABLE_CAPTION_CLEAR,
  CLARITY_COLUMN,
  TOO_MANY_LINKS,
  UNDER_TABLE,
  withRegion,
  NOT_READ,
  NOT_READ_HOME,
} from "@/lib/copy";

export const maxDuration = 300;

// A shared link to the home page shows its own headline. Other pages keep their own titles.
export const metadata: Metadata = {
  openGraph: { ...OPEN_GRAPH, title: SHARE_TITLE },
  twitter: { card: "summary_large_image", title: SHARE_TITLE },
};

const RECENT = 12; // cards in "Recently read"
const INDUSTRIES = 6; // two rows of three, a page at a time

const PROBLEMS: Record<string, string> = {
  address: "We could not use that address. Paste a full https link.",
  limit: `${FREE_USED} ${FREE_STILL}`,
  save: "We could not save that. Try again.",
  busy: TOO_MANY_LINKS,
  full: SITE_FULL,
  off: READINGS_OFF,
};

type Row = Placed<Awaited<ReturnType<typeof loadLeague>>["docs"][number]> & { median: number | null };

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const { q, problem, i } = params;
  const view = readView(params);
  const iview = readIndustryView(params);
  // The table, and how many free readings a signed-in person has left under the box that spends them, at once.
  // The most read list is a nicety: if its counts cannot be read, the page shows without it.
  const [{ docs, upcoming, leagues }, viewer, viewed, refused] = await Promise.all([
    loadLeague(),
    // Read as signed out if it cannot be read: the safe default, which shows no 18+ reading and no paste link.
    getViewer().catch(() => null),
    trending().catch(() => []),
    // Last on the page and a nicety: if it cannot be read, the page shows without it.
    Promise.resolve()
      .then(() => loadNotRead(serverClient(), { lookups: true }))
      .catch(() => []),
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
  const href = (over: Partial<View> & { i?: string; page?: number; iview?: IndustryView }) => {
    const v = { ...view, show: PAGE, order: "desc" as const, ...over };
    const iv = over.iview ?? iview;
    const out = new URLSearchParams();
    if (v.audience !== "consumer") out.set("for", v.audience);
    if (v.kind !== "terms") out.set("kind", v.kind);
    if (iv.audience !== "consumer") out.set("ifor", iv.audience);
    if (iv.kind !== "terms") out.set("ikind", iv.kind);
    if (over.i) out.set("i", over.i);
    if (v.order !== "desc") out.set("order", v.order);
    if (v.show > PAGE) out.set("show", String(v.show));
    if (over.page && over.page > 1) out.set("industries", String(over.page));
    const s = out.toString();
    return s ? `/?${s}` : "/";
  };

  // An industry table carries its own places and median, inside the chosen league.
  // Industries are grouped by their trimmed name, with no name read as "Other"; the filter matches the same way.
  const industryOf = (d: { industry: string | null }) => (d.industry ?? "").trim() || "Other";
  // Only a name we know, so an address cannot put its own words in a heading.
  const industry = typeof i === "string" && ((ADMIN_INDUSTRIES as readonly string[]).includes(i) || docs.some((d) => industryOf(d) === i)) ? i : "";
  const inIndustry = industry ? placeAll(league.rows.filter((d) => industryOf(d) === industry)) : league.rows;
  const industryMedian = inIndustry.length >= MIN_FOR_MEDIAN ? medianOf(inIndustry.map((d) => d.score.value)) : null;
  const median = industry ? industryMedian : league.median;
  const { rows, more } = visibleRows({ key, rows: inIndustry, median }, view);

  // Search looks across every league. Each result keeps its own league's place and median.
  const matches = (d: { company: string; title: string | null; industry: string | null; applies_to?: string | null }) =>
    `${d.company} ${d.title} ${d.industry} ${d.applies_to ?? ""}`.toLowerCase().includes(term);
  const found: Row[] = term
    ? Object.values(leagues)
        .flatMap((l) => l.rows.map((d) => ({ ...d, median: l.median })))
        .filter(matches)
        .sort((a, b) => b.score.value - a.score.value || byName(a, b))
    : [];

  // A search finds the sites that blocked our reader too, with their paste link (the PO, 23 Dec 2026): a name search
  // that only said "Not read yet" hid a page waiting for a human reader. Every entry this visitor may see, old or new.
  const denied = term ? shownTo(refused, seesAdult(viewer)).filter((d) => `${siteOf(d.url) ?? ""} ${d.url}`.toLowerCase().includes(term)) : [];

  // A search finds documents not yet in force too, in their own row. The table's filters never touch this list.
  const soon = term ? upcoming.filter(matches) : upcoming;

  // Mini leagues: top three per industry in the industry section's own league, biggest industries first. The table's
  // switches never change it (the PO, 23 Dec 2026).
  const iLeague = leagues[`${iview.audience}-${iview.kind}` as LeagueKey];
  const groups = new Map<string, typeof iLeague.rows>();
  for (const d of iLeague.rows) groups.set(industryOf(d), [...(groups.get(industryOf(d)) ?? []), d]);
  const minis = [...groups.entries()].filter(([, list]) => list.length >= 3).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  const pages = Math.max(1, Math.ceil(minis.length / INDUSTRIES));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.industries)) || 1));
  const turn = (to: number) => href({ order: view.order, show: view.show, i: industry || undefined, page: to });

  // Who may paste from the short list: anyone signed in with a reading to spend, while readings are on. Admins have no
  // limit. Someone with none left sees that instead of the links.
  const member = !!viewer && !viewer.isAdmin;
  const canPaste = readingsOn() && !!viewer && (viewer.isAdmin || (left ?? 0) > 0);
  const pasteLine = readingsOn() && member ? ((left ?? 0) > 0 ? NOT_READ_HOME.cost : NOT_READ_HOME.none) : null;
  // A visitor gets each site's link too, through sign up. The lookups column waits until a site has been looked up.
  const linked = canPaste || (!viewer && readingsOn());
  const looked = notRead.rows.some((d) => (d.lookups ?? 0) > 0);

  const parents = parentTable(docs);

  return (
    <>
      <section className="hero">
        <h1>{HOME_HEADLINE}</h1>
        <p>{HOME_SUBHEAD}</p>
        <SearchForm q={typeof q === "string" ? q : ""} />
        {typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) && <p className="problem">{PROBLEMS[problem]}</p>}
        {left !== null && problem !== "limit" && <p className="small">{freeLeft(left)}</p>}
      </section>

      {!term && docs.length > 0 && (
        <section className="sec">
          <h2>{RECENTLY_READ}</h2>
          <Carousel label={RECENTLY_READ}>
            {docs.slice(0, RECENT).map((d) => (
              <Link key={d.id} href={`/d/${d.slug}`}>
                <b>{d.company}</b>
                <i>{withRegion(kindWords(d.doc_type), d.applies_to)}</i>
                <strong className="num">{d.score.value.toFixed(1)}</strong>
              </Link>
            ))}
          </Carousel>
        </section>
      )}

      {term && found.length === 0 && denied.length === 0 && soon.length > 0 ? null : term ? (
        <section className="sec">
          <h2>{`Results for “${q}”`}</h2>
          {found.length > 0 && <Board rows={found} median={null} order="desc" withLeague />}
          {found.length === 0 && denied.length === 0 && <p>{readingsOn() ? "Not read yet. Paste the link to its terms page." : NOT_READ_OFF}</p>}
          {denied.length > 0 && (
            <div className="not-read-home" id="not-read-found">
              <h3>{NOT_READ_HOME.heading}</h3>
              <p>{viewer ? NOT_READ_HOME.member : NOT_READ_HOME.visitor}</p>
              <NotReadTable rows={denied} looked={denied.some((d) => (d.lookups ?? 0) > 0)} linked={linked} canPaste={canPaste} />
            </div>
          )}
        </section>
      ) : (
        <section className="sec">
          <div className="switches">
            <p>
              {AUDIENCES.map((a, n) => (
                <Fragment key={a}>
                  {n > 0 && <Slash />}
                  <Link href={href({ audience: a })} scroll={false} prefetch aria-current={a === view.audience ? "true" : undefined}>
                    {AUDIENCE_WORDS[a]}
                  </Link>
                </Fragment>
              ))}
            </p>
            <p>
              {KINDS.map((k, n) => (
                <Fragment key={k}>
                  {n > 0 && <Slash />}
                  <Link href={href({ kind: k })} scroll={false} prefetch aria-current={k === view.kind ? "true" : undefined}>
                    {KIND_PLURAL[k]}
                  </Link>
                </Fragment>
              ))}
            </p>
          </div>
          <h2>
            {industry ? `${industry} league` : leagueHeading(key)}
            <span>
              {industry && <Link href={href({})} scroll={false}>All industries</Link>}
              {industry && median != null && " · "}
              {median != null && leagueSummary(median, inIndustry.length)}
            </span>
          </h2>
          {industry === "Gambling" && <p className="small">{GAMBLING_SCOPE}</p>}
          {rows.length === 0 && <p>{readingsOn() ? "No readings yet. Paste a link to start." : NOT_READ_OFF}</p>}
          {rows.length > 0 && (
            <Board
              rows={rows.map((d) => ({ ...d, median }))}
              median={median}
              order={view.order}
              sortHref={href({ order: view.order === "desc" ? "asc" : "desc", show: view.show, i: industry || undefined })}
              clearHref={href({ order: "clear", show: view.show, i: industry || undefined })}
            />
          )}
          {more && (
            <p className="more">
              <Link href={href({ order: view.order, show: view.show + PAGE, i: industry || undefined })} scroll={false}>
                {SHOW_MORE}
              </Link>
            </p>
          )}
          <p className="small">
            {UNDER_TABLE} <Link href="/method">{HOW_WE_SCORE}</Link>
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
                <i>{withRegion(kindWords(d.doc_type), d.applies_to)}</i>
                <strong className="num">{d.score.value.toFixed(1)}</strong>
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
                <i>{withRegion(kindWords(d.doc_type), d.applies_to)}</i>
                <span className="from">{startsOn(longDate(d.effective_on!))}</span>
                <strong className="num">{d.score.value.toFixed(1)}</strong>
              </Link>
            ))}
          </Carousel>
        </section>
      )}

      {!term && minis.length > 0 && (
        <section className="sec" id="industries">
          <div className="switches">
            <p>
              {AUDIENCES.map((a, n) => (
                <Fragment key={a}>
                  {n > 0 && <Slash />}
                  <Link href={href({ order: view.order, show: view.show, i: industry || undefined, iview: { ...iview, audience: a } })} scroll={false} aria-current={a === iview.audience ? "true" : undefined}>
                    {AUDIENCE_WORDS[a]}
                  </Link>
                </Fragment>
              ))}
            </p>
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
            <span>
              Top three in each
              {pages > 1 && (
                <span className="turn">
                  <Turn to={page > 1 ? turn(page - 1) : null} label={PREVIOUS_INDUSTRIES} arrow="←" />
                  <Turn to={page < pages ? turn(page + 1) : null} label={NEXT_INDUSTRIES} arrow="→" />
                </span>
              )}
            </span>
          </h2>
          <div className="minis">
            {minis.slice((page - 1) * INDUSTRIES, page * INDUSTRIES).map(([name, list]) => (
              <div className="mini" key={name}>
                <h3>
                  <Link href={href({ audience: iview.audience, kind: iview.kind, i: name })}>{name}</Link>
                  <span>
                    {list.length} ranked
                    {list.length >= MIN_FOR_MEDIAN && ` · median ${medianOf(list.map((d) => d.score.value)).toFixed(1)}`}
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
                        <small>{withRegion(kindWords(d.doc_type), d.applies_to)}</small>
                      </Link>
                      <b className="num">{d.score.value.toFixed(1)}</b>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}

      {!term && parents.length > 0 && (
        <section className="sec">
          <h2>
            {BY_PARENT}
            <span>{BY_PARENT_NOTE}</span>
          </h2>
          <div className="mini parents">
            <ol>
              {parents.map((p) => (
                <li key={p.id}>
                  <i className="num">
                    <Place rank={p.rank} shared={p.shared} />
                  </i>
                  <span>
                    {p.company}
                    <small>{p.services.join(", ")}</small>
                  </span>
                  <b className="num">{p.score.value.toFixed(1)}</b>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {!term && notRead.rows.length > 0 && (
        <section className="sec not-read-home" id="not-read">
          <h2>{NOT_READ_HOME.heading}</h2>
          <p>{viewer ? NOT_READ_HOME.member : NOT_READ_HOME.visitor}</p>
          {/* Laid out like the leaderboard: most looked up first (the PO, 23 Dec 2026). */}
          <NotReadTable rows={notRead.rows} looked={looked} linked={linked} canPaste={canPaste} numbered />
          {pasteLine && <p className="small">{pasteLine}</p>}
          <p className="row">
            {!viewer && readingsOn() && (
              <Link className="btn" href="/sign-up">
                {NOT_READ_HOME.join}
              </Link>
            )}
            {notRead.total > notRead.rows.length && <Link href="/not-read">{NOT_READ_HOME.all(notRead.total)}</Link>}
          </p>
        </section>
      )}
    </>
  );
}

// An arrow to the next or previous six industries. At either end it stays in its place, greyed and not a link.
const Turn = ({ to, label, arrow }: { to: string | null; label: string; arrow: string }) =>
  to ? (
    <Link href={to} scroll={false} prefetch aria-label={label}>
      {arrow}
    </Link>
  ) : (
    <span aria-hidden="true">{arrow}</span>
  );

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
    line: `${withRegion(kindWords(d.doc_type), d.applies_to)}${withLeague ? ` · ${AUDIENCE_WORDS[d.service_kind === "business" ? "business" : "consumer"]}` : ""} · ${d.industry}`,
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
                Score {order !== "clear" && <span aria-hidden="true">{arrow}</span>}
              </Link>
            ) : (
              "Score"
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

// The sites that blocked our reader, with the page to open and the paste link. Numbered on the home page only.
type NotReadTableProps = { rows: NotReadDoc[]; looked: boolean; linked: boolean; canPaste: boolean; numbered?: boolean };
function NotReadTable({ rows, looked, linked, canPaste, numbered = false }: NotReadTableProps) {
  return (
    <table className="nr-table">
      <thead>
        <tr>
          {numbered && (
            <th className="rk">
              <span className="sr">#</span>
            </th>
          )}
          <th>{NOT_READ_HOME.cols.site}</th>
          <th className="why">{NOT_READ_HOME.cols.why}</th>
          {looked && <th className="num">{NOT_READ_HOME.cols.lookups}</th>}
          {linked && <th className="go" />}
        </tr>
      </thead>
      <tbody>
        {rows.map((d, i) => (
          <tr key={d.id}>
            {numbered && <td className="rk">{i + 1}</td>}
            <td className="who">
              {/* The page itself, to open and copy from (the PO, 23 Dec 2026). */}
              <b>
                <a href={d.url} target="_blank" rel="noopener nofollow">
                  {siteOf(d.url)}
                </a>
              </b>
              <span>{kindWords(d.doc_type)}</span>
              <span className="why-sm">{NOT_READ_HOME.why[d.refusal_reason as NotReadReason] ?? ""}</span>
            </td>
            <td className="why">{NOT_READ_HOME.why[d.refusal_reason as NotReadReason] ?? ""}</td>
            {looked && <td className="num">{d.lookups ?? 0}</td>}
            {linked && (
              <td className="go">
                {!reservesText(d) && (
                  // A visitor's link goes to sign up, which brings them back to this site's page (the PO, 23 Dec 2026).
                  <Link href={canPaste ? `/d/${d.slug}#paste` : withNext("/sign-up", `/d/${d.slug}`)}>{NOT_READ.paste}</Link>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
