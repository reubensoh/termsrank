import Link from "next/link";
import { NOT_READ, SITE_SENT } from "@/lib/copy";
import { kindWords } from "@/lib/league";
import { loadNotRead, reservesText, shownTo, type NotReadReason } from "@/lib/not-read";
import { seesAdult } from "@/lib/industries";
import { siteOf } from "@/lib/sites";
import { getViewer, serverClient } from "@/lib/supabase/server";

export const metadata = { title: NOT_READ.title, alternates: { canonical: "/not-read" } };
export const maxDuration = 60;

const month = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

// In public (the PO, 22 Dec 2026). Each entry is listed once checked, and checked again once its check is a week old;
// an entry whose site no longer blocks us leaves the list. A server that turned us away is asked again only a day
// after, so a passing fault never lists a site. The checks run in the nightly job only, never when this page loads, so
// no visitor can make us fetch another site (the security audit, 27 Dec 2026). A site that reserves its text gets no invitation to paste it, and an
// entry tagged Gambling or Adult shows only to those who ticked 18 or over (the PO, 23 Dec 2026).
export default async function Page() {
  const db = serverClient();
  const [docs, viewer] = await Promise.all([loadNotRead(db, { lookups: true }), getViewer()]);
  const shown = shownTo(docs, seesAdult(viewer));

  return (
    <>
      <header className="doc-head">
        <h1>{NOT_READ.title}</h1>
      </header>
      <div className="not-read">
        {NOT_READ.intro.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {shown.length === 0 ? (
          <p className="small">{NOT_READ.empty}</p>
        ) : (
          <table className="not-read-list">
            <thead>
              <tr>
                <th scope="col">{NOT_READ.cols.site}</th>
                <th scope="col">{NOT_READ.cols.document}</th>
                <th scope="col">{NOT_READ.cols.reason}</th>
                <th scope="col">{NOT_READ.cols.checked}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => (
                <tr key={d.id}>
                  <td data-label={NOT_READ.cols.site}>
                    <a href={d.url} target="_blank" rel="noopener nofollow">
                      {siteOf(d.url)}
                    </a>
                  </td>
                  <td data-label={NOT_READ.cols.document}>{kindWords(d.doc_type)}</td>
                  <td data-label={NOT_READ.cols.reason}>
                    {d.refusal_reason === "robots_all" && d.refusal_others ? NOT_READ.others(d.refusal_others) : NOT_READ.reasons[d.refusal_reason as NotReadReason]}
                    {d.refusal_rule && (
                      <details className="sent">
                        <summary>{SITE_SENT}</summary>
                        <small>{d.refusal_rule}</small>
                      </details>
                    )}
                  </td>
                  <td data-label={NOT_READ.cols.checked}>
                    {NOT_READ.checked(month(d.refusal_checked_at!))}
                    {!reservesText(d) && (
                      <small>
                        <Link href={`/d/${d.slug}#paste`}>{NOT_READ.paste}</Link>
                      </small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
