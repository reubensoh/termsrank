import Link from "next/link";
import { redirect } from "next/navigation";
import { readMany, readPasted, removeDoc, setIndustry } from "../actions";
import { ADMIN_INDUSTRIES, isHidden } from "@/lib/industries";
import { RECOURSE_MARKER } from "@/lib/copy";
import { getViewer, visitorClient } from "@/lib/supabase/server";

export const metadata = { title: "Admin" };
export const maxDuration = 300;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { queued, problem, url } = await searchParams;
  const supabase = await visitorClient();
  const { data: docs, error } = await supabase
    .from("documents")
    .select("id, slug, company, url, status, error, industry, points(n, raised_by_rule)")
    .order("created_at", { ascending: false });
  // Never an empty list that looks real: a failed query (a migration not yet run, say) stops the page.
  if (error) throw new Error(`Admin list failed: ${error.message}`);

  // Point 7 labels the recourse rule set, for a person to check against the quote.
  const raised = (docs ?? []).filter((d) => (d.points as { n: number; raised_by_rule: boolean }[] | null)?.some((p) => p.n === 7 && p.raised_by_rule));

  return (
    <div className="wide">
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>Read documents</h1>
      </header>
      {queued && <p className="problem">{queued} queued. They appear below as they finish.</p>}
      {problem && <p className="problem">Problem: {String(problem)}</p>}
      <p>
        {RECOURSE_MARKER}: {raised.length}
      </p>
      <section className="sec">
        <h2>Many links</h2>
        <form action={readMany}>
          <p>One link per line. Twelve at most.</p>
          <textarea name="links" rows={6} required />
          <p><button className="btn">Read them</button></p>
        </form>
      </section>
      <section className="sec" id="paste">
        <h2>Paste the text</h2>
        <form action={readPasted}>
          <p>For sites that block robots. Give the source address too.</p>
          <input name="url" placeholder="https://" defaultValue={typeof url === "string" ? url : ""} required />
          <p><textarea name="text" rows={8} required /></p>
          <button className="btn">Read it</button>
        </form>
      </section>
      <section className="sec">
        <h2>All documents</h2>
        <table className="board">
          <tbody>
            {(docs ?? []).map((d) => (
              <tr key={d.id}>
                <td className="who">
                  <Link href={`/d/${d.slug}`}>{d.company}</Link>
                  <span>{d.url}</span>
                  {raised.includes(d) && <span className="problem">{RECOURSE_MARKER}</span>}
                </td>
                <td>{d.status}{d.error ? `: ${d.error}` : ""}</td>
                <td>
                  <form action={setIndustry}>
                    <input type="hidden" name="id" value={d.id} />
                    <select name="industry" defaultValue={d.industry ?? ""} aria-label={`Industry for ${d.company}`}>
                      {!d.industry && <option value="">Not set</option>}
                      {ADMIN_INDUSTRIES.map((i) => (
                        <option key={i} value={i}>
                          {i}
                          {isHidden(i) ? " (hidden)" : ""}
                        </option>
                      ))}
                    </select>{" "}
                    <button className="link">Set</button>
                  </form>
                </td>
                <td>
                  <form action={removeDoc}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="link">Remove</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
