import Link from "next/link";
import { adminHidden, DOC_POINTS_HEADING, HELD_LINE, rankLine } from "@/lib/copy";
import { isHidden } from "@/lib/industries";
import { notFound } from "next/navigation";
import { Live } from "@/app/_ui/live";
import { OpenAll } from "@/app/_ui/open-all";
import { LineMark } from "@/app/_ui/linemark";
import { kindWords, leagueOf, loadLeague, ordinal } from "@/lib/league";
import { applies, labelWords, NOT_COVERED, POINTS, score, type DocType, type Label } from "@/lib/questions";
import { getViewer, serverClient, visitorClient } from "@/lib/supabase/server";

type Quote = { text: string; section: string };

// Links straight to the quoted line in the source page.
function fragment(url: string, quote: string) {
  const w = quote.split(/\s+/).filter(Boolean);
  const enc = (s: string) => encodeURIComponent(s).replace(/-/g, "%2D");
  if (w.length <= 8) return `${url}#:~:text=${enc(w.join(" "))}`;
  return `${url}#:~:text=${enc(w.slice(0, 4).join(" "))},${enc(w.slice(-4).join(" "))}`;
}

export async function generateMetadata({ params }: PageProps<"/d/[slug]">) {
  const { slug } = await params;
  const supabase = await visitorClient();
  const { data } = await supabase.from("documents").select("company, title, industry").eq("slug", slug).maybeSingle();
  return { title: data && !isHidden(data.industry) ? `${data.company} ${data.title}`.trim() : "Reading" };
}

export default async function Page({ params }: PageProps<"/d/[slug]">) {
  const { slug } = await params;
  const supabase = await visitorClient();
  const { data: doc } = await supabase.from("documents").select("*, points(n, label, finding, quotes)").eq("slug", slug).maybeSingle();
  if (!doc) {
    // The database rule hides these rows from the public. Say so plainly, and show nothing of the document.
    const { data: held } = await serverClient().from("documents").select("industry").eq("slug", slug).maybeSingle();
    if (held && isHidden(held.industry)) return <Held />;
    notFound();
  }
  const hidden = isHidden(doc.industry);
  const viewer = hidden ? await getViewer() : null;
  if (hidden && !viewer?.isAdmin) return <Held />;

  if (doc.status !== "done") {
    const failed = doc.status === "failed";
    const admin = failed ? await getViewer() : null;
    return (
      <div className="waiting">
        {!failed && <Live id={doc.id} />}
        <h1>{failed ? "We could not read this one" : "Reading the small print"}</h1>
        {!failed && <div className="pulse" />}
        <p>{failed ? doc.error : "This takes about half a minute. The page updates itself."}</p>
        <p className="small">{doc.url}</p>
        {failed && <p>Some sites block robots, or need a browser to load.</p>}
        {failed && admin?.isAdmin && (
          <p>
            <Link href={`/admin?url=${encodeURIComponent(doc.url)}#paste`}>Paste the text by hand instead</Link>
          </p>
        )}
        {failed && !admin?.isAdmin && <p>Try the page that holds the full text.</p>}
        {failed && <Link href="/">Back to the table</Link>}
      </div>
    );
  }

  const type = doc.doc_type as DocType;
  const points = (doc.points as { n: number; label: Label; finding: string; quotes: Quote[] }[]).sort((a, b) => a.n - b.n);
  const s = score(type, points);
  const others = (doc.other_docs ?? []) as { name: string; quote: string }[];
  // The document's own league gives its place and its median.
  const { leagues } = await loadLeague();
  const key = leagueOf({ service_kind: doc.service_kind ?? null, doc_type: type });
  const league = leagues[key];
  const median = league.median;
  const readOn = new Date(doc.read_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const place = league.rows.find((d) => d.id === doc.id)?.rank;
  const back = key === "consumer-terms" ? "/" : `/?${new URLSearchParams({ ...(key.startsWith("business") ? { for: "business" } : {}), ...(key.endsWith("privacy") ? { kind: "privacy" } : {}) })}`;

  return (
    <>
      <p className="back">
        <Link href={back}>← League table</Link>
      </p>
      {hidden && <p className="problem">{adminHidden(doc.industry)}</p>}
      <header className="doc-head">
        <div className="co">
          {doc.industry} · {doc.service_kind === "business" ? "For businesses" : "For consumers"}
        </div>
        <h1>{doc.company}</h1>
        <p className="kind">{doc.title || kindWords(type)}</p>
        <a className="src" href={doc.url} rel="noopener nofollow" target="_blank">
          {doc.url}
        </a>
        <p className="dates">
          {doc.own_date ? `The document is dated ${doc.own_date}.` : "The document gives no date."} We read it on {readOn}.
        </p>
        <p className="dates">
          Our AI can be wrong. Think we got something wrong? Tell us at{" "}
          <a href="mailto:support@termsrank.com">support@termsrank.com</a>. Quote the section and we will check.
        </p>
      </header>

      <section className="band">
        <div className="big num">
          {s.value.toFixed(1)}
          <small> / 100</small>
          <div className="bar">
            <i style={{ width: `${s.value}%` }} />
            {median != null && <u style={{ left: `${median}%` }} />}
          </div>
          {median != null && <span className="med">Median {median.toFixed(1)}</span>}
        </div>
        <div>
          {/* Every complete reading is ranked (see tests/ranking.test.ts), so a missing place means missing points. */}
          {place && (
            <p>
              <b>{rankLine(ordinal(place), league.rows.length, key)}</b>
            </p>
          )}
          <p>
            {s.found} of 8 points found. Scored on {s.applying} points.
          </p>
          {doc.clarity != null && (
            <p className="clarity">
              Clarity <b className="num">{doc.clarity}</b> / 100. How plainly it is written. Not used in the rank.
            </p>
          )}
        </div>
      </section>

      <h2 className="ask">{DOC_POINTS_HEADING}</h2>
      <div className="strip">
        {points.map((p) => (
          <div key={p.n}>
            <LineMark label={p.label} muted={!applies(type, p.n, p.label)} />
            {POINTS[p.n - 1].short}
          </div>
        ))}
      </div>
      <div className="key">
        <span><LineMark label="C" /> Left: in your favour</span>
        <span><LineMark label="R" /> Right: company keeps the right</span>
        <span><LineMark label="X" /> Dashed: not found</span>
      </div>

      <div className="tools">
        <OpenAll />
      </div>
      <section className="points">
        {points.map((p) => {
          const counts = applies(type, p.n, p.label);
          return (
            <details key={p.n} open={p.n === points.find((x) => x.label !== "X")?.n}>
              <summary>
                <span className="n">{p.n}</span>
                <span className="q">
                  {POINTS[p.n - 1].q}
                  <small>{p.finding}</small>
                </span>
                <span className="l">{counts ? labelWords(p.label, p.n) : NOT_COVERED}</span>
                <LineMark label={p.label} muted={!counts} />
              </summary>
              <div className="body">
                {p.quotes.length === 0 && <p className="small">No quote for this point.</p>}
                <div className={p.label === "R" || p.label === "N" ? "quotes lg" : "quotes"}>
                  {p.quotes.map((q, i) => (
                    <blockquote key={i}>
                      <mark>{q.text}</mark>
                      <cite>
                        {q.section && `${q.section} · `}
                        <a href={fragment(doc.url, q.text)} target="_blank" rel="noopener nofollow">
                          See it in the document
                        </a>
                      </cite>
                    </blockquote>
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </section>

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
                  <a href={fragment(doc.url, o.quote)} target="_blank" rel="noopener nofollow">
                    See it in the document
                  </a>
                </cite>
              </blockquote>
            ))}
          </div>
          <p className="small">We read this page only, not the documents it lists.</p>
        </section>
      )}

      <section className="sec">
        <h2>About this reading</h2>
        <dl className="facts">
          <dt>Read on</dt>
          <dd>{readOn}</dd>
          <dt>Document dated</dt>
          <dd>{doc.own_date || "No date given"}</dd>
          <dt>Length</dt>
          <dd>{Number(doc.word_count).toLocaleString("en-GB")} words</dd>
          <dt>Read by</dt>
          <dd>{doc.model}, prompt {doc.prompt_version}</dd>
          <dt>Checked by a person</dt>
          <dd>Not yet</dd>
        </dl>
        <p className="small">
          This is a reading, not legal advice. <Link href="/method">How we score</Link>
        </p>
      </section>
    </>
  );
}

// What the public sees for a document the guard hides.
function Held() {
  return (
    <div className="waiting">
      <p>{HELD_LINE}</p>
      <Link href="/">← League table</Link>
    </div>
  );
}
