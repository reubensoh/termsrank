import Link from "next/link";
import { redirect } from "next/navigation";
import { settleHeld } from "@/app/actions";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { ADMIN_SETTLE } from "@/lib/copy";
import { POINTS } from "@/lib/questions";
import { loadHeld, SETTLE_EXPECTED } from "@/lib/settle-held";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { PROMPT_VERSION } from "@/lib/versions";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

const PROBLEMS: Record<string, string> = {
  already: ADMIN_SETTLE.already,
  plan: ADMIN_SETTLE.stop,
  failed: ADMIN_SETTLE.failed,
};

// Admins only: prints every change settling the earlier readings would make, before anything is written, and writes
// them all at once only when they match the audit. Labels and scores only: no finding or quote from a held reading.
export default async function Page({
  searchParams,
}: PageProps<"/admin/settle">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { problem, done } = await searchParams;
  const { plan, settled, ready } = await loadHeld(
    serverClient(),
    PROMPT_VERSION,
  );
  const said =
    typeof problem === "string" && Object.hasOwn(PROBLEMS, problem)
      ? PROBLEMS[problem]
      : null;
  const name = (n: number) =>
    POINTS.find((p) => p.n === n)?.short ?? `Point ${n}`;
  const moved = plan.docs.filter((d) => d.changes.length || d.problems.length);
  const rows: [string, number, number][] = [
    ["documents", plan.totals.documents, SETTLE_EXPECTED.documents],
    ["labels that change", plan.totals.labels, SETTLE_EXPECTED.labels],
    ["points not scored", plan.totals.unsteady, SETTLE_EXPECTED.unsteady],
    ["scores that move", plan.totals.scores, SETTLE_EXPECTED.scores],
  ];

  return (
    <div className="wide">
      <p className="back">
        <Link href="/admin">← Admin</Link>
      </p>
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>{ADMIN_SETTLE.title}</h1>
      </header>
      {ADMIN_SETTLE.how.map((l) => (
        <p key={l}>{l}</p>
      ))}
      {said && (
        <p className="problem" role="alert">
          {said}
        </p>
      )}
      {done === "1" && <p role="status">{ADMIN_SETTLE.done}</p>}
      {!ready && <p className="problem">{ADMIN_SETTLE.notReady}</p>}
      {settled && !done && <p>{ADMIN_SETTLE.already}</p>}

      {/* Once settled, the plan worked out again finds nothing to change: its totals would only mislead. */}
      {!settled && (
        <table className="admin-list">
          <thead>
            <tr>
              <th scope="col">{ADMIN_SETTLE.found}</th>
              <th scope="col">Plan</th>
              <th scope="col">Audit</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([what, got, want]) => (
              <tr key={what} className={got === want ? undefined : "problem"}>
                <th scope="row">{what}</th>
                <td>{got}</td>
                <td>{want}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!settled &&
        plan.problems.map((p) => (
          <p key={p} className="problem">
            {p}
          </p>
        ))}

      {!settled && (
        <>
          <h2>What changes</h2>
          <table className="admin-list">
            <thead>
              <tr>
                <th scope="col">Document</th>
                <th scope="col">Labels</th>
                <th scope="col">Score</th>
              </tr>
            </thead>
            <tbody>
              {moved.map((d) => (
                <tr key={d.id}>
                  <th scope="row">{d.name}</th>
                  <td>
                    {d.changes.map((c) => (
                      <div key={c.n}>
                        {c.n} {name(c.n)}: {c.from} to {c.to}
                      </div>
                    ))}
                    {d.problems.map((p) => (
                      <div key={p} className="problem">
                        {p}
                      </div>
                    ))}
                  </td>
                  <td>
                    {d.scoreFrom === d.scoreTo
                      ? d.scoreFrom.toFixed(1)
                      : `${d.scoreFrom.toFixed(1)} to ${d.scoreTo.toFixed(1)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {plan.ok && ready ? (
            <form action={settleHeld}>
              <ConfirmButton
                label={ADMIN_SETTLE.button}
                busy={ADMIN_SETTLE.busy}
                question={ADMIN_SETTLE.question}
                className="btn"
              />
            </form>
          ) : (
            <p className="problem">{ADMIN_SETTLE.stop}</p>
          )}
        </>
      )}
    </div>
  );
}
