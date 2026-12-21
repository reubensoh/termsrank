import { redirect } from "next/navigation";
import { NOT_READ } from "@/lib/copy";
import { kindWords } from "@/lib/league";
import { checkRefusal, isStale, mayList, type NotReadReason } from "@/lib/not-read";
import { siteOf } from "@/lib/sites";
import { getViewer, serverClient } from "@/lib/supabase/server";

export const metadata = { title: NOT_READ.title };
export const maxDuration = 60;

const month = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

// Admins only until the list is cleared to go public. Each entry is checked again before it is listed, and again once
// its check is a week old; an entry whose site now allows reading leaves the list.
export default async function Page() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const db = serverClient();
  const [{ data: docs, error }, { data: adminRows }] = await Promise.all([
    db
      .from("documents")
      .select("id, url, doc_type, status, site_refused, created_by, refusal_reason, refusal_rule, refusal_checked_at")
      .eq("site_refused", true)
      .eq("status", "failed"),
    db.from("admins").select("user_id"),
  ]);
  if (error) throw new Error(`Not read list failed: ${error.message}`);
  const admins = new Set((adminRows ?? []).map((a) => String(a.user_id)));
  const listed = (docs ?? []).filter((d) => mayList(d, admins));

  const rows = await Promise.all(
    listed.map(async (d) => {
      if (!isStale(d.refusal_checked_at)) return d;
      const found = await checkRefusal(d.url);
      const now = new Date().toISOString();
      const change = { refusal_reason: found?.reason ?? null, refusal_rule: found?.rule ?? null, refusal_checked_at: now };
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
        <div className="co">{NOT_READ.admin}</div>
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
                    {NOT_READ.reasons[d.refusal_reason as NotReadReason]}
                    <small title={d.refusal_rule ?? undefined}>{d.refusal_rule}</small>
                  </td>
                  <td>{NOT_READ.checked(month(d.refusal_checked_at!))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
