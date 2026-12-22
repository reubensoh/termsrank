import Link from "next/link";
import { NOT_READ } from "@/lib/copy";
import { kindWords } from "@/lib/league";
import { checkRefusal, isStale, mayList, SERVER_REFUSAL, serverDue, type NotReadReason } from "@/lib/not-read";
import { siteOf } from "@/lib/sites";
import { serverClient } from "@/lib/supabase/server";

export const metadata = { title: NOT_READ.title };
export const maxDuration = 60;

const month = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

// In public (the PO, 22 Dec 2026). Each entry is checked again before it is listed, and again once its check is a week
// old; an entry whose site no longer blocks us leaves the list. A server that turned us away is asked again only a day
// after, so a passing fault never lists a site.
export default async function Page() {
  const db = serverClient();
  const { data: docs, error } = await db
    .from("documents")
    .select("id, slug, url, doc_type, status, error, created_at, site_refused, refusal_reason, refusal_rule, refusal_others, refusal_checked_at")
    .eq("site_refused", true)
    .eq("status", "failed");
  if (error) throw new Error(`Not read list failed: ${error.message}`);
  const listed = (docs ?? []).filter((d) => mayList(d));

  const rows = await Promise.all(
    listed.map(async (d) => {
      if (!isStale(d.refusal_checked_at)) return d;
      const byServer = d.error === SERVER_REFUSAL;
      if (byServer && !serverDue(d.created_at)) return d;
      const found = await checkRefusal(d.url, { server: byServer });
      const now = new Date().toISOString();
      const change = { refusal_reason: found?.reason ?? null, refusal_rule: found?.rule ?? null, refusal_others: found?.others ?? null, refusal_checked_at: now };
      await db.from("documents").update(change).eq("id", d.id);
      return { ...d, ...change };
    }),
  );
  const shown = rows
    .filter((d) => d.refusal_reason && d.refusal_checked_at)
    .sort((a, b) => String(siteOf(a.url)).localeCompare(String(siteOf(b.url)), "en-GB"));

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
                  <td>{siteOf(d.url)}</td>
                  <td>{kindWords(d.doc_type)}</td>
                  <td>
                    {d.refusal_reason === "robots_all" && d.refusal_others ? NOT_READ.others(d.refusal_others) : NOT_READ.reasons[d.refusal_reason as NotReadReason]}
                    <small title={d.refusal_rule ?? undefined}>{d.refusal_rule}</small>
                  </td>
                  <td>
                    {NOT_READ.checked(month(d.refusal_checked_at!))}
                    <small>
                      <Link href={`/d/${d.slug}`}>{NOT_READ.paste}</Link>
                    </small>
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
