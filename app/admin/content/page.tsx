import Link from "next/link";
import { redirect } from "next/navigation";
import { ADMIN_CONTENT as C, ADMIN_NUMBERS } from "@/lib/copy";
import { CSV_NAME, TOP_DOCUMENTS, contentSummary, loadContent, type Cell, type Shown, type Table } from "@/lib/content";
import { getViewer } from "@/lib/supabase/server";

export const metadata = { title: C.title };
export const dynamic = "force-dynamic";

const looksLikeLink = (v: Cell) => typeof v === "string" && /^https:\/\//.test(v);
// Columns of numbers line up on the right, as on the numbers page. Worked out once per table.
// A score is written as the site writes it ("18.0"), so a figure in words counts as a number too.
const isFigure = (v: Cell) => typeof v === "number" || (typeof v === "string" && /^\d{1,3}\.\d$/.test(v));
const numberColumns = (rows: Cell[][]) => new Set(rows.flatMap((r) => r.flatMap((v, i) => (isFigure(v) ? [i] : []))));
const first = (s: Shown) => (Array.isArray(s) ? s[0] : s);
const csvOf = (t: Table) => `/admin/content/${CSV_NAME[t.key]}.csv`;

// One cell: the first column links to the document's page; "3 of 59" for a pair; a web address as a link.
function cellOf(t: Table, r: Cell[], s: Shown, j: number) {
  if (Array.isArray(s)) return r[s[0]] === null ? null : C.placeOf(Number(r[s[0]]), Number(r[s[1]]));
  if (j === 0 && typeof r[0] === "string" && t.key !== "notRead") return <Link href={`/d/${r[0]}`}>{r[s]}</Link>;
  if (looksLikeLink(r[s])) return <a href={String(r[s])}>{String(r[s])}</a>;
  return r[s];
}

// Admins only, and read only: nothing here starts a reading or changes a document (lib/content.ts).
// Short by default (29 Dec 2026): the top documents and the changes worth a post; "Show all" and the CSV files carry
// every row, at one plain address each, so a person or a tool reading the page misses nothing.
export default async function Page({ searchParams }: PageProps<"/admin/content">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { all } = await searchParams;
  const tables = await loadContent();
  const nums = new Map(tables.map((t) => [t.key, numberColumns(t.rows)]));
  const summary = contentSummary(tables);
  const allDocs = all === "documents";

  return (
    <div className="wide content-page">
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>{C.title}</h1>
      </header>
      <p>
        <Link href="/admin">Read documents</Link>
        {" · "}
        <Link href="/admin/numbers">{ADMIN_NUMBERS.link}</Link> ({C.more})
      </p>
      <p className="summary">
        <strong>{C.summary(summary)}</strong>
      </p>
      <p>{C.rules.join(" ")}</p>

      <nav aria-label={C.contents} className="jump">
        {tables.map((t, n) => (
          <span key={t.key}>
            {n > 0 && " · "}
            <a href={`#${t.key}`}>
              {t.title} ({C.count(t.rows.length)})
            </a>
          </span>
        ))}
      </nav>

      {tables.map((t) => {
        const pageRows = t.key === "documents" && !allDocs ? t.rows.slice(0, TOP_DOCUMENTS) : (t.pageRows ?? t.rows);
        const left = t.rows.length - pageRows.length;
        return (
          <section key={t.key} id={t.key}>
            <h2 id={`${t.key}-head`}>{t.title}</h2>
            <p>
              {t.about} ({C.count(t.rows.length)}) ·{" "}
              <a href={csvOf(t)} download aria-label={C.download(t.title)}>
                {C.csv}
              </a>
            </p>
            {!t.rows.length ? (
              <p>{C.empty}</p>
            ) : !t.show ? (
              <p>{C.csvOnly}</p>
            ) : !pageRows.length ? (
              // A quiet week: every move is small, so no empty table, just where the moves are.
              <p className="more">
                {C.quiet} {C.smaller(left)}
              </p>
            ) : (
              <>
                <div className="table-scroll" tabIndex={0} role="region" aria-labelledby={`${t.key}-head`}>
                  <table className="mtable">
                    <thead>
                      <tr>
                        {t.show.map((s) => (
                          <th key={first(s)} scope="col" className={nums.get(t.key)!.has(first(s)) ? "num" : undefined}>
                            {t.cols[first(s)]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((r, n) => (
                        <tr key={`${r[0]}-${n}`}>
                          {t.show!.map((s, j) => (
                            <td key={first(s)} className={nums.get(t.key)!.has(first(s)) ? "num" : undefined}>
                              {cellOf(t, r, s, j)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {t.key === "documents" ? (
                  <p className="more">
                    {allDocs ? (
                      <Link href="/admin/content#documents">{C.showTop(TOP_DOCUMENTS)}</Link>
                    ) : left > 0 ? (
                      <Link href="/admin/content?all=documents#documents">{C.showAll(t.rows.length)}</Link>
                    ) : null}{" "}
                    {C.allInCsv}
                  </p>
                ) : left > 0 ? (
                  <p className="more">{C.smaller(left)}</p>
                ) : null}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
