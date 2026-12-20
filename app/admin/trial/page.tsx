import Link from "next/link";
import { redirect } from "next/navigation";
import { runTrial } from "@/app/actions";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { ADMIN_TRIAL } from "@/lib/copy";
import { leftOut } from "@/lib/left-out";
import { labelWords, NEXT_VALUE, POINTS, VALUE } from "@/lib/questions";
import { NEXT_VERSION } from "@/lib/reading-next";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { compare, TRIAL_AT_ONCE, type Trial, type TrialDoc } from "@/lib/trial";
import { PROMPT_VERSION } from "@/lib/versions";

export const metadata = { title: "Admin" };
export const maxDuration = 300;

const PROBLEMS: Record<string, string> = {
  none: "Choose at least one published document.",
  off: "Readings are switched off.",
};

// Admins only: try the candidate instructions on chosen documents and see every label and place that would move.
export default async function Page({ searchParams }: PageProps<"/admin/trial">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { problem, started } = await searchParams;
  const db = serverClient();
  const { data: rows } = await db
    .from("documents")
    .select("id, company, title, url, doc_type, service_kind, points(n, label)")
    .eq("status", "done")
    .order("company");
  const docs = ((rows ?? []) as (TrialDoc & { url: string })[]).filter((d) => !leftOut(d.url));
  const { data: trials } = await db.from("reader_trials").select("document_id, points, error, created_at").eq("version", NEXT_VERSION);
  const result = compare(docs, (trials ?? []) as Trial[]);
  const said = typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;
  const pct = (v: number) => v.toFixed(1);

  return (
    <div className="wide">
      <p className="back">
        <Link href="/admin">← Admin</Link>
      </p>
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>Try the new instructions</h1>
      </header>
      <p>
        Now: {PROMPT_VERSION}, with No promise either way at {VALUE.N * 100} marks. Trying: {NEXT_VERSION}, at {NEXT_VALUE.N * 100} marks. {ADMIN_TRIAL.how}
      </p>
      {said && (
        <p className="problem" role="alert">
          {said}
        </p>
      )}
      {typeof started === "string" && (
        <p className="problem" role="status">
          {ADMIN_TRIAL.started(Number(started))}
        </p>
      )}

      <section className="sec">
        <h2>Results</h2>
        {result.rows.length === 0 ? (
          <p>No results yet.</p>
        ) : (
          <ul className="admin-counts">
            <li>
              Documents tried: <b>{result.rows.length}</b>
            </li>
            <li>
              Labels that move: <b>{result.labelsMoved}</b> of {result.labels}
            </li>
            <li>
              Places that move: <b>{result.placesMoved}</b>
            </li>
          </ul>
        )}
        {result.rows.length > 0 && <p className="small">{ADMIN_TRIAL.places} {ADMIN_TRIAL.open}</p>}
        {result.failed.map((f) => (
          <p key={f.company + f.title} className="problem">
            {f.company}, {f.title}: {f.error}
          </p>
        ))}
        {result.rows.map((r) => (
          <details key={r.id} className="trial">
            <summary>
              <span className="trial-name">
                {r.company} <span className="quiet">{r.title}</span>
              </span>
              <span className="trial-line">
                {pct(r.now)} → <b>{pct(r.after)}</b> · {r.points.filter((p) => p.moved).length} of 8 moved
              </span>
            </summary>
            <p>
              Score now <b>{pct(r.now)}</b>. With the new marks only, {pct(r.marks)}. With the new instructions and marks, <b>{pct(r.after)}</b>. Place among those
              tried: {r.placeNow} now, {r.placeAfter} after.
            </p>
            <table className="admin-list trial-table">
              <colgroup>
                <col className="c-q" />
                <col className="c-now" />
                <col className="c-new" />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>Question</th>
                  <th>Now</th>
                  <th>New</th>
                  <th>New finding</th>
                </tr>
              </thead>
              <tbody>
                {r.points.map((p) => (
                  <tr key={p.n} className={p.moved ? "moved" : undefined}>
                    <td>
                      {p.n}. {POINTS[p.n - 1].short}
                    </td>
                    <td>{labelWords(p.was, p.n)}</td>
                    <td>
                      {p.moved ? <b>{labelWords(p.will, p.n)}</b> : labelWords(p.will, p.n)}
                      {p.moved && <span className="quiet">Moved</span>}
                    </td>
                    <td>{p.finding}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        ))}
      </section>

      <section className="sec">
        <h2>Choose documents</h2>
        <form action={runTrial}>
          <p>{ADMIN_TRIAL.choose(TRIAL_AT_ONCE)}</p>
          <ul className="trial-pick">
            {docs.map((d) => (
              <li key={d.id}>
                <label>
                  <input type="checkbox" name="id" value={d.id} />
                  <span>
                    {d.company}, {d.title} <span className="quiet">{new URL(d.url).pathname}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <ConfirmButton className="btn" label="Try the new instructions" busy="Starting…" question={ADMIN_TRIAL.confirm} />
        </form>
      </section>
    </div>
  );
}
