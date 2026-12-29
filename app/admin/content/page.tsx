import Link from "next/link";
import { redirect } from "next/navigation";
import { ADMIN_CONTENT as C, ADMIN_NUMBERS } from "@/lib/copy";
import { CSV_NAME, loadContent, type Cell } from "@/lib/content";
import { getViewer } from "@/lib/supabase/server";

export const metadata = { title: C.title };
export const dynamic = "force-dynamic";

const looksLikeLink = (v: Cell) => typeof v === "string" && /^https:\/\//.test(v);
// Columns of numbers line up on the right, as on the numbers page. Worked out once per table.
// A score is written as the site writes it ("18.0"), so a figure in words counts as a number too.
const isFigure = (v: Cell) => typeof v === "number" || (typeof v === "string" && /^\d{1,3}\.\d$/.test(v));
const numberColumns = (rows: Cell[][]) => new Set(rows.flatMap((r) => r.flatMap((v, i) => (isFigure(v) ? [i] : []))));

// Admins only, and read only: nothing here starts a reading or changes a document (lib/content.ts).
export default async function Page() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const tables = await loadContent();
  const nums = new Map(tables.map((t) => [t.key, numberColumns(t.rows)]));

  return (
    <div className="wide content-page">
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>{C.title}</h1>
      </header>
      <p>
        <Link href="/admin">Read documents</Link>
        {" · "}
        <Link href="/admin/numbers">{ADMIN_NUMBERS.link}</Link>
      </p>
      {C.lede.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p>{C.more}</p>

      <nav aria-label={C.contents}>
        <h2>{C.contents}</h2>
        <ul>
          {tables.map((t) => (
            <li key={t.key}>
              <a href={`#${t.key}`}>{t.title}</a> ({C.count(t.rows.length)}){" "}
              <a href={`/admin/content/${CSV_NAME[t.key]}.csv`} download>
                {C.download(t.title)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {tables.map((t) => (
        <section key={t.key} id={t.key}>
          <h2 id={`${t.key}-head`}>{t.title}</h2>
          <p>
            {t.about} ({C.count(t.rows.length)})
          </p>
          <p>
            <a href={`/admin/content/${CSV_NAME[t.key]}.csv`} download>
              {C.download(t.title)}
            </a>
          </p>
          {!t.rows.length ? (
            <p>{C.empty}</p>
          ) : !t.show ? (
            <p>{C.csvOnly}</p>
          ) : (
            <div className="table-scroll" tabIndex={0} role="region" aria-labelledby={`${t.key}-head`}>
              <table className="mtable">
                <thead>
                  <tr>
                    {t.show.map((i) => (
                      <th key={i} scope="col" className={nums.get(t.key)!.has(i) ? "num" : undefined}>
                        {t.cols[i]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r, n) => (
                    <tr key={`${r[0]}-${n}`}>
                      {t.show!.map((i, j) => (
                        <td key={i} className={nums.get(t.key)!.has(i) ? "num" : undefined}>
                          {j === 0 && typeof r[0] === "string" && t.key !== "notRead" ? (
                            <Link href={`/d/${r[0]}`}>{r[i]}</Link>
                          ) : looksLikeLink(r[i]) ? (
                            <a href={String(r[i])}>{String(r[i])}</a>
                          ) : (
                            r[i]
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
