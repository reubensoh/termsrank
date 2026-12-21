import Link from "next/link";
import { redirect } from "next/navigation";
import { findAllFacts, publishDoc, readAgain, readMany, readOlder, setAllowance, readPasted, removeDoc, setFacts, setIndustry } from "../actions";
import { ADMIN_INDUSTRIES, isHidden } from "@/lib/industries";
import { FIND_FACTS_AT_ONCE, factsToFind } from "@/lib/find-facts";
import { ADMIN_APPLIES_TO, ADMIN_CONFIRM, ADMIN_FACTS, BUSY, READING_NOW, BATCH_WAITING, RECOURSE_MARKER } from "@/lib/copy";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { FREE_READINGS } from "@/lib/questions";
import { olderReadings, READ_OLDER_AT_ONCE } from "@/lib/older";
import { PROMPT_VERSION } from "@/lib/versions";
import { PendingButton } from "@/app/_ui/pending-button";
import { RefreshWhile } from "@/app/_ui/refresh-while";
import { busyNow } from "@/lib/busy";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { ReloadAfter } from "@/app/_ui/reload-after";

// Plain words for what went wrong, by the code an action sends back.
const ADMIN_PROBLEMS: Record<string, string> = {
  address: "That address cannot be read.",
  allowance: "That number was not saved. Use 0 to 1000.",
  busy: "That one is still reading. Wait for it to finish.",
  changed: "That reading changed after you opened this page. Check it again.",
  date: "That date was not saved. Use a real date.",
  industry: "Choose an industry from the list.",
  "left-out": "We do not read that site.",
  name: "Give a company name.",
  "no-account": "No account has that email. They must sign up first.",
  off: "Readings are switched off.",
  replaced: "A newer version replaces that document.",
  replaces: "It can only replace an older version of the same kind.",
  save: "That was not saved. Try again.",
  short: "Paste at least 200 words.",
};
const STATES: Record<string, string> = { done: "Read", failed: "Failed", reading: "Reading", queued: "Waiting" };

// A batch just started: no new one for this long, so batches never pile up (one heavy run at a time).
export const BATCH_WAIT_SECONDS = 120;

export const metadata = { title: "Admin" };
export const maxDuration = 300;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { queued, problem, url, saved } = await searchParams;
  // A batch was just started. The page holds the batch buttons back for a while, then opens itself again.
  const running = typeof queued === "string" && Number(queued) > 0;
  // The server key: the public key cannot read a link's error or tries (the page checked this is an admin).
  const { data: docs, error } = await serverClient()
    .from("documents")
    .select("id, slug, company, url, status, error, industry, parent, applies_to, region_by, region_flag, region_checked_at, parent_by, parent_flag, parent_checked_at, reading_started_at, effective_on, awaiting_check, paste_count, read_at, doc_type, replaces, prompt_version, points(n, raised_by_rule)")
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
  const facts = factsToFind(docs ?? []);
  // While anything is being read, the list refreshes itself, so each row shows when it is done.
  const working = (docs ?? []).some((d) => busyNow(d) || ["reading", "queued"].includes(d.status));
  const { data: allowances } = await serverClient().rpc("list_allowances");

  return (
    <div className="wide">
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>Read documents</h1>
      </header>
      <p>
        <Link href="/admin/trial">Try the new instructions</Link>
      </p>
      {queued === "0" && <p className="problem">Nothing to read. Every link was read before, or cannot be read.</p>}
      {running && <p className="problem">{queued} started. Each one updates in the list below when it is done.</p>}
      {running && <ReloadAfter seconds={BATCH_WAIT_SECONDS} to="/admin" />}
      {working && <RefreshWhile />}
      {typeof problem === "string" && <p className="problem">{ADMIN_PROBLEMS[problem] ?? "Something went wrong. Try again."}</p>}
      <ul className="admin-counts">
        <li>
          Waiting for you to publish: <b>{waiting.length}</b>
        </li>
        <li>
          {RECOURSE_MARKER}: <b>{raised.length}</b>
        </li>
      </ul>
      {older.length > 0 && (
        <section className="sec" id="older">
          <h2>Readings to update: {older.length}</h2>
          <form action={readOlder}>
            <p>
              We changed how the AI reads (now {PROMPT_VERSION}). Update {READ_OLDER_AT_ONCE} at a time, from the text we hold. Each
              batch takes about two minutes.
            </p>
            {running ? (
              <p>{BATCH_WAITING}</p>
            ) : (
              <p>
                <PendingButton label={`Update ${Math.min(READ_OLDER_AT_ONCE, older.length)}`} busy="Starting…" />
              </p>
            )}
          </form>
        </section>
      )}
      {facts.length > 0 && (
        <section className="sec" id="facts">
          <h2>{ADMIN_FACTS.heading(facts.length)}</h2>
          <form action={findAllFacts}>
            <p>{ADMIN_FACTS.how}</p>
            {running ? (
              <p>{BATCH_WAITING}</p>
            ) : (
              <p>
                <PendingButton label={ADMIN_FACTS.button(Math.min(FIND_FACTS_AT_ONCE, facts.length))} busy="Starting…" />
              </p>
            )}
          </form>
        </section>
      )}
      <section className="sec" id="allowances">
        <h2>Free readings for one person</h2>
        <form action={setAllowance}>
          <p>Everyone gets {FREE_READINGS}. They need an account first. Set 0 to stop their readings.</p>
          {saved === "allowance" && <p className="problem">Saved.</p>}
          <input name="email" type="email" placeholder="Their email" required aria-label="Their email" />{" "}
          <input name="readings" type="number" min={0} max={1000} defaultValue={10} required aria-label="Free readings" />{" "}
          <PendingButton label="Save" busy={BUSY.save} />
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
        <h2>Read many links</h2>
        <form action={readMany}>
          <p>One link per line, up to 12.</p>
          <textarea name="links" rows={6} required />
          <p>{running ? BATCH_WAITING : <PendingButton label="Read them" busy="Starting…" />}</p>
        </form>
      </section>
      <section className="sec" id="paste">
        <h2>{"Paste a document's text"}</h2>
        <form action={readPasted}>
          <p>{"For sites that block our reader, or PDFs. Add the page's address, then paste the text."}</p>
          <input name="url" placeholder="https://" defaultValue={typeof url === "string" ? url : ""} required aria-label="The page's address" />
          <p>
            <textarea name="text" rows={8} required aria-label="The document's text" />
          </p>
          <PendingButton label="Read it" busy="Starting…" />
        </form>
      </section>
      <section className="sec">
        <h2>All documents</h2>
        <table className="admin-list">
          <colgroup>
            <col className="c-doc" />
            <col className="c-state" />
            <col className="c-details" />
            <col className="c-actions" />
          </colgroup>
          <thead>
            <tr>
              <th>Document</th>
              <th>State</th>
              <th>Details</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(docs ?? []).map((d) => (
              <tr key={d.id}>
                <td>
                  <b className="name">{d.company}</b>
                  <a className="url" href={d.url} title={d.url} target="_blank" rel="noopener noreferrer">
                    {d.url}
                  </a>
                  {d.status === "done" && (
                    <span className="admin-links">
                      <Link href={`/d/${d.slug}`} target="_blank">
                        Our reading
                      </Link>
                      <span aria-hidden="true">·</span>
                      <Link href={`/admin/text/${d.id}`} target="_blank">
                        {d.paste_count > 0 ? "Pasted text" : "Text we read"}
                      </Link>
                    </span>
                  )}
                  {raised.includes(d) && <span className="note">{RECOURSE_MARKER}</span>}
                  {d.region_flag && <span className="note">{d.region_flag}</span>}
                  {d.parent_flag && <span className="note">{d.parent_flag}</span>}
                  {waiting.includes(d) && (
                    <form action={publishDoc} className="publish">
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="read_at" value={d.read_at} />
                      <span className="note">{d.paste_count > 0 ? "Pasted text. Compare it with the page first." : "A site nobody has published. Check the name and the page first."}</span>
                      <PendingButton label="Publish" busy={BUSY.publish} />
                    </form>
                  )}
                </td>
                <td>
                  {busyNow(d) ? <b>{READING_NOW}</b> : (STATES[d.status] ?? d.status)}
                  {waiting.includes(d) && <span className="quiet">Not published</span>}
                  {d.error ? <span className="quiet">{d.error}</span> : null}
                </td>
                <td>
                  <div className="facts-form">
                    <form action={setIndustry}>
                      <input type="hidden" name="id" value={d.id} />
                      <label htmlFor={`industry-${d.id}`}>Industry</label>
                      <select id={`industry-${d.id}`} name="industry" defaultValue={d.industry ?? ""}>
                        {!d.industry && <option value="">Not set</option>}
                        {ADMIN_INDUSTRIES.map((i) => (
                          <option key={i} value={i}>
                            {i}
                            {isHidden(i) ? " (hidden)" : ""}
                          </option>
                        ))}
                      </select>
                      <PendingButton className="link" label="Save" busy={BUSY.save} />
                    </form>
                    <form action={setFacts}>
                      <input type="hidden" name="id" value={d.id} />
                      <label htmlFor={`company-${d.id}`}>Name</label>
                      <input id={`company-${d.id}`} name="company" defaultValue={d.company} required maxLength={60} />
                      <PendingButton className="link" label="Save" busy={BUSY.save} />
                    </form>
                    <form action={setFacts}>
                      <input type="hidden" name="id" value={d.id} />
                      <label htmlFor={`parent-${d.id}`}>Parent</label>
                      <input id={`parent-${d.id}`} name="parent" defaultValue={d.parent ?? ""} placeholder="None" maxLength={80} />
                      <PendingButton className="link" label="Save" busy={BUSY.save} />
                    </form>
                    <form action={setFacts}>
                      <input type="hidden" name="id" value={d.id} />
                      <label htmlFor={`applies-${d.id}`}>{ADMIN_APPLIES_TO.label}</label>
                      <input id={`applies-${d.id}`} name="applies_to" defaultValue={d.applies_to ?? ""} placeholder={ADMIN_APPLIES_TO.empty} maxLength={40} />
                      <PendingButton className="link" label="Save" busy={BUSY.save} />
                    </form>
                    <form action={setFacts}>
                      <input type="hidden" name="id" value={d.id} />
                      <label htmlFor={`effective-${d.id}`}>In force from</label>
                      <input id={`effective-${d.id}`} name="effective_on" type="date" defaultValue={d.effective_on ?? ""} />
                      <PendingButton className="link" label="Save" busy={BUSY.save} />
                    </form>
                    {d.status === "done" && sameKind(d).length > 0 && (
                      <form action={setFacts}>
                        <input type="hidden" name="id" value={d.id} />
                        <label htmlFor={`replaces-${d.id}`}>Replaces</label>
                        <select id={`replaces-${d.id}`} name="replaces" defaultValue={d.replaces ?? ""}>
                          <option value="">Nothing</option>
                          {sameKind(d).map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.url}
                            </option>
                          ))}
                        </select>
                        <PendingButton className="link" label="Save" busy={BUSY.save} />
                      </form>
                    )}
                  </div>
                </td>
                <td>
                  {!busyNow(d) && (
                    <form action={readAgain}>
                      <input type="hidden" name="id" value={d.id} />
                      <ConfirmButton label="Read again" busy="Starting…" question={ADMIN_CONFIRM.readAgain(d.company)} />
                    </form>
                  )}
                  <form action={removeDoc}>
                    <input type="hidden" name="id" value={d.id} />
                    <ConfirmButton label="Remove" busy="Removing…" question={ADMIN_CONFIRM.remove(d.company)} />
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
