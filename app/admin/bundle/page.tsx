import Link from "next/link";
import { redirect } from "next/navigation";
import { runBundleTrial } from "@/app/actions";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { BUNDLE_AT_ONCE, BUNDLE_VERSION } from "@/lib/bundle";
import { ADMIN_BUNDLE } from "@/lib/copy";
import { leansOn, preview, type WithPoints } from "@/lib/inherit";
import { labelWords, POINTS, score, type DocType, type Label } from "@/lib/questions";
import { labelOf } from "@/lib/sub-documents";
import { LINK_FIELDS } from "@/lib/sub-shown";
import { getViewer, serverClient } from "@/lib/supabase/server";

export const metadata = { title: "Admin" };
export const maxDuration = 300;

type Doc = WithPoints & { id: string; slug: string; url: string };
type Quote = { text: string; section?: string; from?: string | null };
type BundlePoint = { n: number; label: Label; finding: string; quotes: Quote[] };
type Row = { document_id: string; points: BundlePoint[] | null; error: string | null; created_at: string };

const PROBLEMS: Record<string, string> = { none: ADMIN_BUNDLE.none, off: ADMIN_BUNDLE.off, long: ADMIN_BUNDLE.long(1) };

// Admins only (the PO, 27 Dec 2026): each add-on read in one call with the documents it names, beside its own labels
// and the rule's preview. A trial: nothing here is shown to the public or ranked.
export default async function Page({ searchParams }: PageProps<"/admin/bundle">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { problem, started, long } = await searchParams;
  const db = serverClient();
  const { data } = await db.from("documents").select(`${LINK_FIELDS}, url, points(n, label)`).eq("status", "done").order("company");
  const docs = (data ?? []) as unknown as Doc[];
  const addOns = docs.filter((d) => d.kind === "add_on" && leansOn(d, docs).length > 0);
  const { data: trials } = await db
    .from("reader_trials")
    .select("document_id, points, error, created_at")
    .eq("version", BUNDLE_VERSION)
    .order("created_at", { ascending: false });
  const latest = new Map<string, Row>();
  for (const t of (trials ?? []) as Row[]) if (!latest.has(t.document_id)) latest.set(t.document_id, t);
  const byId = new Map(docs.map((d) => [d.id, d]));
  const said = typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;

  return (
    <div className="wide">
      <p className="back">
        <Link href="/admin">← Admin</Link>
      </p>
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>{ADMIN_BUNDLE.title}</h1>
      </header>
      <p>
        {ADMIN_BUNDLE.note} {ADMIN_BUNDLE.how}
      </p>
      {said && (
        <p className="problem" role="alert">
          {said}
        </p>
      )}
      {typeof started === "string" && (
        <p className="problem" role="status">
          {ADMIN_BUNDLE.started(Number(started))}
        </p>
      )}
      {typeof long === "string" && (
        <p className="problem" role="status">
          {ADMIN_BUNDLE.long(Number(long))}
        </p>
      )}
      {addOns.length === 0 && <p>{ADMIN_BUNDLE.noAddOns}</p>}
      <form action={runBundleTrial}>
        {addOns.map((d) => {
          const p = preview(d, docs);
          const t = latest.get(d.id);
          const type = d.doc_type as DocType;
          const together = t?.points ? score(type, t.points).value.toFixed(1) : null;
          return (
            <section className="sec addon-preview" key={d.id}>
              <h2>
                <label>
                  <input type="checkbox" name="id" value={d.id} /> {labelOf(d)}
                </label>
              </h2>
              <p className="small">
                {ADMIN_BUNDLE.with}: {p.parents.map((x) => labelOf(x)).join("; ")}
              </p>
              <p>
                {together === null
                  ? t?.error
                    ? ADMIN_BUNDLE.failed
                    : ADMIN_BUNDLE.notYet
                  : ADMIN_BUNDLE.summary(p.alone.value.toFixed(1), p.filled.value.toFixed(1), together)}
              </p>
              {t?.points && (
                <table>
                  <thead>
                    <tr>
                      {ADMIN_BUNDLE.head.map((h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {p.points.map((x) => {
                      const b = t.points!.find((q) => q.n === x.n);
                      const from = [...new Set((b?.quotes ?? []).map((q) => q.from).filter((f): f is string => !!f))].map((id) => byId.get(id));
                      return (
                        <tr key={x.n}>
                          <td>
                            {x.n} {POINTS[x.n - 1].short}
                          </td>
                          <td>{labelWords(x.own, x.n)}</td>
                          <td>{labelWords(x.label, x.n)}</td>
                          <td>{b ? labelWords(b.label, x.n) : ""}</td>
                          <td>
                            {from.map((f, i) =>
                              f ? (
                                <Link key={f.id} href={`/d/${f.slug}`} target="_blank">
                                  {i > 0 ? "; " : ""}
                                  {labelOf(f)}
                                </Link>
                              ) : null,
                            )}
                          </td>
                          <td className="small">{b?.finding ?? ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
          );
        })}
        {addOns.length > 0 && (
          <p>
            <ConfirmButton className="btn" label={ADMIN_BUNDLE.button} busy={ADMIN_BUNDLE.busy} question={ADMIN_BUNDLE.confirm} /> <span className="small">{ADMIN_BUNDLE.choose(BUNDLE_AT_ONCE)}</span>
          </p>
        )}
      </form>
    </div>
  );
}
