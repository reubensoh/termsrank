import Link from "next/link";
import { redirect } from "next/navigation";
import { publishDoc, readAgain, readMany, readOlder, setAllowance, readPasted, removeDoc, setFacts, setIndustry } from "../actions";
import { ADMIN_INDUSTRIES, isHidden } from "@/lib/industries";
import { RECOURSE_MARKER } from "@/lib/copy";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { FREE_READINGS } from "@/lib/questions";
import { olderReadings, READ_OLDER_AT_ONCE } from "@/lib/older";
import { PROMPT_VERSION } from "@/lib/versions";

export const metadata = { title: "Admin" };
export const maxDuration = 300;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { queued, problem, url, saved } = await searchParams;
  // The server key: the public key cannot read a link's error or tries (the page checked this is an admin).
  const { data: docs, error } = await serverClient()
    .from("documents")
    .select("id, slug, company, url, status, error, industry, parent, effective_on, awaiting_check, paste_count, read_at, doc_type, replaces, prompt_version, points(n, raised_by_rule)")
    .order("created_at", { ascending: false });
  // Never an empty list that looks real: a failed query (a migration not yet run, say) stops the page.
  if (error) throw new Error(`Admin list failed: ${error.message}`);

  // Point 7 labels the recourse rule set, for a person to check against the quote.
  const raised = (docs ?? []).filter((d) => (d.points as { n: number; raised_by_rule: boolean }[] | null)?.some((p) => p.n === 7 && p.raised_by_rule));

  // Other readings of the same company and kind: what a document could replace.
  const sameKind = (d: { id: string; company: string; doc_type: string | null }) =>
    (docs ?? []).filter((o) => o.id !== d.id && o.status === "done" && o.doc_type === d.doc_type && o.company.trim().toLowerCase() === d.company.trim().toLowerCase());

  const waiting = (docs ?? []).filter((d) => d.awaiting_check && d.status === "done");
  const older = olderReadings(docs ?? [], PROMPT_VERSION);
  const { data: allowances } = await serverClient().rpc("list_allowances");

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
      <p>Waiting for you to publish: {waiting.length}</p>
      {older.length > 0 && (
        <section className="sec" id="older">
          <h2>Read under an older prompt: {older.length}</h2>
          <form action={readOlder}>
            <p>
              Reads {READ_OLDER_AT_ONCE} again from the text we hold, under {PROMPT_VERSION}. Wait for them to finish before the next click.
            </p>
            <p><button className="btn">Read {Math.min(READ_OLDER_AT_ONCE, older.length)} again</button></p>
          </form>
        </section>
      )}
      <section className="sec" id="allowances">
        <h2>Free readings for one person</h2>
        <form action={setAllowance}>
          <p>Everyone has {FREE_READINGS}. The person must have an account first. 0 stops their new readings.</p>
          {saved === "allowance" && <p className="problem">Saved.</p>}
          <input name="email" type="email" placeholder="Their email" required aria-label="Their email" />{" "}
          <input name="readings" type="number" min={0} max={1000} defaultValue={10} required aria-label="Free readings" />{" "}
          <button className="btn">Save</button>
        </form>
        {(allowances ?? []).length > 0 && (
          <ul>
            {(allowances as { email: string; free_readings: number }[]).map((a) => (
              <li key={a.email}>
                {a.email}: {a.free_readings}
              </li>
            ))}
          </ul>
        )}
      </section>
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
                  {waiting.includes(d) && (
                    <form action={publishDoc}>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="read_at" value={d.read_at} />
                      <span className="problem">
                        {d.paste_count > 0 ? "Pasted text. Compare it with the page first." : "A site nobody has published. Check the name and the page first."}
                      </span>{" "}
                      <button className="link">Publish</button>
                    </form>
                  )}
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
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <input name="company" defaultValue={d.company} required maxLength={60} aria-label={`Company name for ${d.url}`} />
                    <button className="link">Save</button>
                  </form>
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <input name="parent" defaultValue={d.parent ?? ""} placeholder="Parent company" maxLength={80} aria-label={`Parent company of ${d.company}`} />
                    <button className="link">Save</button>
                  </form>
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <input name="effective_on" type="date" defaultValue={d.effective_on ?? ""} aria-label={`Date ${d.company} takes effect`} />
                    <button className="link">Save</button>
                  </form>
                  {d.status === "done" && sameKind(d).length > 0 && (
                    <form action={setFacts}>
                      <input type="hidden" name="id" value={d.id} />
                      <select name="replaces" defaultValue={d.replaces ?? ""} aria-label={`Older version that ${d.url} replaces`}>
                        <option value="">Replaces nothing</option>
                        {sameKind(d).map((o) => (
                          <option key={o.id} value={o.id}>
                            Replaces {o.url}
                          </option>
                        ))}
                      </select>{" "}
                      <button className="link">Save</button>
                    </form>
                  )}
                </td>
                <td>
                  <form action={readAgain}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="link">Read again</button>
                  </form>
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
