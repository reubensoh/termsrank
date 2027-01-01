import Link from "next/link";
import { ADMIN_SETTLE, ADMIN_BUNDLE } from "@/lib/copy";
import { redirect } from "next/navigation";
import {
  catchUp as catchUpAction,
  readWaitingNow,
  showAnyway,
  markChecked,
  removeCheck,
  publishDoc,
  comparePasted,
  readAgain,
  readMany,
  setAllowance,
  readPasted,
  removeDoc,
  setFacts,
  setIndustry,
  lookedAtCompany,
  keepLiveReading,
} from "../actions";
import { loadMixed } from "@/lib/companies";
import { ADMIN_INDUSTRIES, isHidden, isSignedInOnly } from "@/lib/industries";
import { CATCH_UP_AT_ONCE, catchUpList } from "@/lib/catch-up";
import { waitingCount, WAITING_AT_ONCE } from "@/lib/wait-list";
import { ADMIN_BOARD_CHECK, ADMIN_SWAP_BACK } from "@/lib/copy";
import {
  ADMIN_APPLIES_TO,
  ADMIN_CATCH_UP,
  WAIT_LIST,
  ADMIN_CONFIRM,
  ADMIN_LIST,
  ADMIN_SUGGESTED,
  BUSY,
  READING_NOW,
  BATCH_WAITING,
  RECOURSE_MARKER,
  ADMIN_PASTE,
  ADMIN_COMPARE,
  ADMIN_RECENT,
  ADMIN_REPEAT,
  ADMIN_HELD_KIND,
  ADMIN_PREVIEW,
  ADMIN_CHECK,
  ADMIN_INDUSTRY,
  PASTE_HOW,
} from "@/lib/copy";
import { docName, heldBySystem, labelOf, SUB_KINDS, whereShown } from "@/lib/sub-documents";
import { preview, type WithPoints } from "@/lib/inherit";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { ADMIN_CONTENT, ADMIN_NUMBERS, ADMIN_PROBLEMS, ALLOWANCE_LEFT, NOT_READ } from "@/lib/copy";
import { heldLine } from "@/lib/held-why";
import { needs, type NeedsDoc } from "@/lib/needs-you";
import { FREE_READINGS, labelWords, POINTS } from "@/lib/questions";
import { PROMPT_VERSION } from "@/lib/versions";
import { kindWords } from "@/lib/league";
import { versionLines } from "@/lib/admin-versions";
import { parentLean, regionLean, type Lean as LeanWay } from "@/lib/region";
import { PendingButton } from "@/app/_ui/pending-button";
import { RefreshWhile } from "@/app/_ui/refresh-while";
import { busyNow } from "@/lib/busy";
import { sentencesNeeded } from "@/lib/paste-check";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { ReloadAfter } from "@/app/_ui/reload-after";

// What the free readings form sends back is shown beside that form, where the page lands, not at the top.
const ALLOWANCE_PROBLEMS = new Set(["allowance", "no-account", "allowance-save"]);
const STATES: Record<string, string> = {
  done: "Read",
  failed: "Failed",
  reading: "Reading",
  queued: "Waiting",
};

// A batch just started: no new one for this long, so batches never pile up (one heavy run at a time).
export const BATCH_WAIT_SECONDS = 120;

export const metadata = { title: "Admin", robots: { index: false } };
export const maxDuration = 300;

export default async function Page({ searchParams }: PageProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const { queued, problem, url, saved, q, all, compared, pid, f, n, qf, qn, in: problemIn } = await searchParams;
  // A problem from a document's industry form shows in that form (31 Dec 2026).
  const industryProblem = problemIn === "industry";
  const num = (v: string | string[] | undefined) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : 0);
  const counts = [num(f), num(n), num(qf), num(qn)] as const;
  // A batch was just started. The page holds the batch buttons back for a while, then opens itself again.
  const running = typeof queued === "string" && Number(queued) > 0;
  // The server key: the public key cannot read a link's error or tries (the page checked this is an admin).
  const { data: docs, error } = await serverClient()
    .from("documents")
    .select(
      "id, slug, company, title, other_docs, url, status, error, industry, parent, applies_to, region_by, region_flag, region_quote, parent_quote, region_suggested, parent_suggested, site_refused, same_as, kind, kind_quote, kind_by, kind_checked_at, kind_version, held_from, industry_suggested, industry_reason, industry_set_at, checked_at, checked_by_name, region_checked_at, parent_by, parent_flag, parent_checked_at, reading_started_at, effective_on, awaiting_check, paste_count, read_at, doc_type, replaces, prompt_version, swap_back_at, swap_back_version, swap_back_times, points(n, label, raised_by_rule)",
    )
    .order("created_at", { ascending: false });
  // Never an empty list that looks real: a failed query (a migration not yet run, say) stops the page.
  if (error) throw new Error(`Admin list failed: ${error.message}`);

  // Point 7 labels the recourse rule set, for a person to check against the quote.
  const raised = (docs ?? []).filter((d) =>
    (d.points as { n: number; raised_by_rule: boolean }[] | null)?.some(
      (p) => p.n === 7 && p.raised_by_rule,
    ),
  );

  // Other readings of the same company and kind: what a document could replace.
  const sameKind = (d: {
    id: string;
    company: string;
    doc_type: string | null;
  }) =>
    (docs ?? []).filter(
      (o) =>
        o.id !== d.id &&
        o.status === "done" &&
        o.doc_type === d.doc_type &&
        o.company.trim().toLowerCase() === d.company.trim().toLowerCase(),
    );

  // Pages whose site showed an earlier version again, for a person (1 Jan 2027), with our reading of that earlier text.
  const swapBack = (docs ?? []).filter((d) => (d.swap_back_times ?? 0) > 0 && d.swap_back_version);
  const { data: earlier } = swapBack.length
    ? await serverClient()
        .from("document_versions")
        .select("id, read_at, points")
        .in(
          "id",
          swapBack.map((d) => d.swap_back_version as string),
        )
    : { data: [] };
  const earlierOf = new Map((earlier ?? []).map((v) => [v.id as string, v as { read_at: string | null; points: { n: number; label: string }[] }]));
  const labelsOf = (pts: { n: number; label: string }[] | null) =>
    [...(pts ?? [])]
      .sort((a, b) => a.n - b.n)
      .map((p) => p.label)
      .join(" ");
  const sgDay = (at: string | null) => (at ? new Date(at).toLocaleDateString("en-GB", { timeZone: "Asia/Singapore", day: "numeric", month: "short", year: "numeric" }) : "");

  // Every document the system judged a sub-document, held now or shown by a person since (a record, not a gate).
  const systemHeld = (docs ?? []).filter((d) => !!d.kind && d.kind !== "main" && !!d.kind_checked_at);
  const waiting = (docs ?? []).filter(
    (d) => d.awaiting_check && d.status === "done",
  );
  // One list of documents to bring up to date. Only those whose text we hold can be done in a batch.
  const pending = catchUpList(docs ?? [], PROMPT_VERSION);
  // Readings waiting for the AI's spending limit to reset (26 Dec 2026).
  const waitingForAi = await waitingCount(serverClient());
  const { data: held } = pending.length
    ? await serverClient()
        .from("document_texts")
        .select("document_id")
        .in(
          "document_id",
          pending.map((j) => j.doc.id),
        )
    : { data: [] };
  const withText = new Set((held ?? []).map((t) => t.document_id));
  const catchUp = pending.filter((j) => withText.has(j.doc.id));
  const noText = pending.length - catchUp.length;
  // While anything is being read, the list refreshes itself, so each row shows when it is done.
  const working = (docs ?? []).some(
    (d) => busyNow(d) || ["reading", "queued"].includes(d.status),
  );
  const { data: allowances } = await serverClient().rpc("list_allowances");

  // What needs a person, in words, document by document. Those come first and open; the rest sit closed, by name.
  type Doc = NonNullable<typeof docs>[number];
  // The tests live in lib/needs-you.ts, so the count beside Admin in the masthead matches this list. A held document
  // stays in the full list, and in Held by the system, with its compare box.
  const why = (d: Doc): string[] => {
    const n = needs(d as unknown as NeedsDoc);
    return [
      n.publish && ADMIN_LIST.why.publish,
      n.failed && ADMIN_LIST.why.failed,
      n.region && ADMIN_LIST.why.region,
      n.parent && ADMIN_LIST.why.parent,
      n.recourse && ADMIN_LIST.why.recourse,
      n.industry && ADMIN_LIST.why.industry,
    ].filter((w) => typeof w === "string");
  };
  const find = typeof q === "string" ? q.trim().toLowerCase() : "";
  const shown = (docs ?? []).filter(
    (d) =>
      !find ||
      d.company.toLowerCase().includes(find) ||
      d.url.toLowerCase().includes(find),
  );
  const needsYou = shown.filter((d) => why(d).length > 0);
  // Companies with Gambling or Adult documents beside ordinary ones, waiting for a look before their row shows to the
  // public (the company board, 1 Jan 2027).
  const toLook = (await loadMixed(serverClient()).catch(() => [])).filter((m) => !m.looked);
  // Versions: a newer one sits above the one it replaces, and each says when it applies (lib/admin-versions.ts).
  const version = versionLines(docs ?? []);
  // Documents being read come first, then the rest by name, terms before privacy, newest version first.
  const reading = (d: Doc) => busyNow(d) || ["reading", "queued"].includes(d.status);
  const byName = (a: Doc, b: Doc) =>
    Number(reading(b)) - Number(reading(a)) ||
    a.company.localeCompare(b.company, "en-GB") ||
    Number(a.doc_type !== "terms") - Number(b.doc_type !== "terms") ||
    version.depth(a.id) - version.depth(b.id);
  const others = shown.filter((d) => why(d).length === 0).sort(byName);
  // Unless an admin searches or asks for all, only the most recently added show: being read first, then newest first,
  // since the documents come newest first. The count above still says how many there are.
  const everything = !!find || all === "1";
  const recent = everything
    ? others
    : shown
        .filter((d) => why(d).length === 0)
        .sort((a, b) => Number(reading(b)) - Number(reading(a)))
        .slice(0, ADMIN_RECENT.shown);
  const count = (w: string) =>
    (docs ?? []).filter((d) => why(d).includes(w)).length;

  return (
    <div className="wide">
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>Read documents</h1>
      </header>
      <p>
        <Link href="/admin/numbers">{ADMIN_NUMBERS.link}</Link>
        {" · "}
        <Link href="/admin/content">{ADMIN_CONTENT.link}</Link>
        {" · "}
        <Link href="/admin/trial">Try the new instructions</Link>
        {" · "}
        <Link href="/admin/bundle">{ADMIN_BUNDLE.link}</Link>
        {" · "}
        <Link href="/admin/settle">{ADMIN_SETTLE.link}</Link>
        {" · "}
        <Link href="/not-read">{NOT_READ.link}</Link>
      </p>
      {queued === "0" && (
        <p className="problem">
          Nothing to read. Every link was read before, or cannot be read.
        </p>
      )}
      {running && (
        <p className="problem">
          {queued} started. Each one updates in the list below when it is done.
        </p>
      )}
      {running && <ReloadAfter seconds={BATCH_WAIT_SECONDS} to="/admin" />}
      {working && <RefreshWhile />}
      {compared === "1" && <p className="problem">{ADMIN_COMPARE.passed(...counts).join(" ")}</p>}
      {typeof problem === "string" && !ALLOWANCE_PROBLEMS.has(problem) && typeof pid !== "string" && (
        <p className="problem">
          {ADMIN_PROBLEMS[problem] ?? "Something went wrong. Try again."}
        </p>
      )}
      {swapBack.length > 0 && (
        <section className="sec" id="swap-back">
          <h2>{ADMIN_SWAP_BACK.heading(swapBack.length)}</h2>
          {swapBack.map((d) => {
            const v = earlierOf.get(d.swap_back_version as string);
            const live = labelsOf(d.points as { n: number; label: string }[] | null);
            const then = labelsOf(v?.points ?? null);
            return (
              <div key={d.id} className="facts-form">
                <p>
                  <Link href={`/d/${d.slug}`}>{d.company}</Link> <small>{d.title ?? docName({ company: d.company, doc_type: d.doc_type ?? null })}</small>
                </p>
                <p>
                  {ADMIN_SWAP_BACK.why} {ADMIN_SWAP_BACK.times(d.swap_back_times ?? 0, sgDay(d.swap_back_at))}
                </p>
                <p>
                  {ADMIN_SWAP_BACK.live(live)}
                  <br />
                  {ADMIN_SWAP_BACK.then(then, sgDay(v?.read_at ?? null))}
                </p>
                <p>
                  <b>{live === then ? ADMIN_SWAP_BACK.same : ADMIN_SWAP_BACK.differ}</b> {ADMIN_SWAP_BACK.how}
                </p>
                <form action={keepLiveReading}>
                  <input type="hidden" name="id" value={d.id} />
                  <button type="submit">{ADMIN_SWAP_BACK.button}</button>
                </form>
              </div>
            );
          })}
        </section>
      )}
      {toLook.length > 0 && (
        <section className="sec" id="companies">
          <h2>{ADMIN_BOARD_CHECK.heading}</h2>
          {toLook.map((m) => (
            <div key={m.key} className="facts-form">
              <p>
                <b>{m.name}</b> {ADMIN_BOARD_CHECK.why}
              </p>
              <ul className="subdocs">
                {m.ordinary.map((d) => (
                  <li key={d.id}>
                    <Link href={`/d/${d.slug}`}>{d.company}</Link>
                    <small>{d.title ?? docName({ company: d.company, doc_type: d.doc_type ?? null })}</small>
                  </li>
                ))}
              </ul>
              <form action={lookedAtCompany}>
                <input type="hidden" name="company" value={m.key} />
                <button type="submit">{ADMIN_BOARD_CHECK.button}</button>
              </form>
            </div>
          ))}
        </section>
      )}
      {(needsYou.length > 0 || find) && (
        <section className="sec" id="needs-you">
          <h2>{ADMIN_LIST.needsYou(needsYou.length)}</h2>
          <ul className="admin-counts">
            {[
              ["Waiting for you to publish", waiting.length],
              [RECOURSE_MARKER, raised.length],
              [ADMIN_LIST.why.failed, count(ADMIN_LIST.why.failed)],
              [ADMIN_LIST.why.region, count(ADMIN_LIST.why.region)],
              [ADMIN_LIST.why.parent, count(ADMIN_LIST.why.parent)],
            ].map(([w, n]) =>
              n ? (
                <li key={w}>
                  {w}: <b>{n}</b>
                </li>
              ) : null,
            )}
          </ul>
          {needsYou.length > 0 && <List docs={needsYou} />}
        </section>
      )}
      {waitingForAi > 0 && (
        <section className="sec" id="waiting">
          <h2>{WAIT_LIST.heading(waitingForAi)}</h2>
          <form action={readWaitingNow} className="admin-tool">
            <p>
              {WAIT_LIST.how} {WAIT_LIST.nightly}
            </p>
            <PendingButton label={WAIT_LIST.button(Math.min(WAITING_AT_ONCE, waitingForAi))} busy={BUSY.save} className="btn" />
          </form>
        </section>
      )}
      {(catchUp.length > 0 || noText > 0) && (
        <section className="sec" id="update">
          <h2>{ADMIN_CATCH_UP.heading(catchUp.length)}</h2>
          <form action={catchUpAction} className="admin-tool">
            <p>{ADMIN_CATCH_UP.how}</p>
            <div>
              {noText > 0 && (
                <p className="quiet">{ADMIN_CATCH_UP.noText(noText)}</p>
              )}
              {catchUp.length > 0 &&
                (running ? (
                  <p>{BATCH_WAITING}</p>
                ) : (
                  <PendingButton
                    label={ADMIN_CATCH_UP.button(
                      Math.min(CATCH_UP_AT_ONCE, catchUp.length),
                    )}
                    busy="Starting…"
                  />
                ))}
            </div>
          </form>
        </section>
      )}
      <section className="sec" id="add">
        <h2>{ADMIN_LIST.add}</h2>
        <form action={readMany} className="admin-tool">
          <div>
            <h3>Read many links</h3>
            <p>One link per line, up to 12.</p>
          </div>
          <div>
            <textarea
              name="links"
              rows={4}
              required
              aria-label="Links to read"
            />
            <p>
              {running ? (
                BATCH_WAITING
              ) : (
                <PendingButton label="Read them" busy="Starting…" />
              )}
            </p>
          </div>
        </form>
        <form action={readPasted} className="admin-tool" id="paste">
          <div>
            <h3>{"Paste a document's text"}</h3>
            <p>
              {ADMIN_PASTE.how}
            </p>
          </div>
          <div>
            <input
              name="url"
              placeholder="https://"
              defaultValue={typeof url === "string" ? url : ""}
              required
              aria-label="The page's address"
            />
            <textarea
              name="text"
              rows={5}
              required
              aria-label="The document's text"
            />
            <label className="paste-how">
              {PASTE_HOW.label}
              <select name="how" required defaultValue="">
                <option value="" disabled>
                  {PASTE_HOW.choose}
                </option>
                {Object.entries(PASTE_HOW.ways).map(([v, words]) => (
                  <option key={v} value={v}>
                    {words}
                  </option>
                ))}
              </select>
            </label>
            <p>
              <PendingButton label="Read it" busy="Starting…" />
            </p>
          </div>
        </form>
        <form action={setAllowance} className="admin-tool" id="allowances">
          <div>
            <h3>Free readings for one person</h3>
            <p>
              Everyone gets {FREE_READINGS}. They need an account first. Set 0
              to stop their readings.
            </p>
          </div>
          <div>
            {saved === "allowance" && <p className="problem">Saved.</p>}
            {typeof problem === "string" && ALLOWANCE_PROBLEMS.has(problem) && (
              <p className="problem" role="alert">{ADMIN_PROBLEMS[problem]}</p>
            )}
            <div className="admin-inline">
              <input
                name="email"
                type="email"
                placeholder="Their email"
                required
                aria-label="Their email"
              />
              <input
                name="readings"
                type="number"
                min={0}
                max={1000}
                defaultValue={10}
                required
                aria-label="Free readings"
              />
              <PendingButton label="Save" busy={BUSY.save} />
            </div>
            {(allowances ?? []).length > 0 && (
              <ul className="admin-people">
                {(allowances as { email: string; free_readings: number; used?: number }[]).map(
                  (a) => (
                    <li key={a.email}>
                      {a.email}: {typeof a.used === "number" ? ALLOWANCE_LEFT(Math.max(0, a.free_readings - a.used), a.free_readings) : a.free_readings}
                    </li>
                  ),
                )}
              </ul>
            )}
          </div>
        </form>
      </section>
      {systemHeld.length > 0 && (
        <section className="sec" id="held-kinds">
          <details>
            <summary>
              <h2>{ADMIN_HELD_KIND.list(systemHeld.length)}</h2>
            </summary>
            <p>{ADMIN_HELD_KIND.note}</p>
            <ul className="held-kinds">
              {systemHeld.map((d) => (
                <li key={d.id}>
                  <b>
                    {d.company} {d.doc_type === "privacy" ? "Privacy" : "Terms"}
                  </b>{" "}
                  {d.kind && d.kind !== "main" ? ADMIN_HELD_KIND.kinds[d.kind as (typeof SUB_KINDS)[number]] : null}
                  {d.kind_by === "person" ? ` ${ADMIN_HELD_KIND.shown}` : ""}
                  {d.kind_quote && <q>{d.kind_quote}</q>}
                  {d.kind_by !== "person" &&
                    (() => {
                      const { under, missing } = whereShown(d, docs ?? []);
                      const names = [...new Set(under.map(docName))].join(", ");
                      return (
                        <span className="where-shown">
                          {under.length ? ADMIN_HELD_KIND.under(names) : ADMIN_HELD_KIND.nowhere}
                          {missing.length > 0 ? ` ${ADMIN_HELD_KIND.missing(missing.join(", "))}` : ""}
                        </span>
                      );
                    })()}
                  {d.kind === "add_on" && d.kind_by !== "person" && <AddOnPreview d={d as unknown as WithPoints} docs={(docs ?? []) as unknown as WithPoints[]} />}
                  <span className="when">
                    {d.kind_checked_at ? shortDate(d.kind_checked_at) : ""} · {d.kind_version}
                  </span>
                  <span className="admin-links">
                    <Link href={`/d/${d.slug}`} target="_blank">
                      Our reading
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link href={`/admin/text/${d.id}`} target="_blank">
                      Text we read
                    </Link>
                  </span>
                  {heldBySystem(d) && d.held_from && (
                    <form action={showAnyway}>
                      <input type="hidden" name="id" value={d.id} />
                      <button type="submit" className="link">
                        {ADMIN_HELD_KIND.show}
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
      <section className="sec" id="documents">
        <h2>{ADMIN_LIST.others(others.length)}</h2>
        <form className="admin-find" action="/admin#documents">
          <label htmlFor="admin-q">{ADMIN_LIST.find}</label>
          <input
            id="admin-q"
            name="q"
            type="search"
            defaultValue={find}
            placeholder={ADMIN_LIST.findHint}
          />
          <button className="btn ghost">{ADMIN_LIST.findButton}</button>
          {find && <Link href="/admin#documents">{ADMIN_LIST.showAll}</Link>}
        </form>
        {others.length > 0 ? (
          <>
            {!everything && others.length > recent.length && <p className="quiet">{ADMIN_RECENT.line(recent.length)}</p>}
            <List docs={recent} />
            {!everything && others.length > recent.length && (
              <p className="admin-more">
                <Link href="/admin?all=1#documents">{ADMIN_RECENT.all(others.length)}</Link>
              </p>
            )}
            {all === "1" && !find && (
              <p className="admin-more">
                <Link href="/admin#documents">{ADMIN_RECENT.back}</Link>
              </p>
            )}
          </>
        ) : (
          <p className="quiet">{ADMIN_LIST.none}</p>
        )}
      </section>
    </div>
  );

  // One line per document: its name, kind and site, industry, state and date read. Opened, the links, the notes, its
  // actions on the left, and each detail to change on the right.
  function List({ docs: list }: { docs: Doc[] }) {
    return (
      <div className="admin-docs">
        <div className="admin-row admin-heads" aria-hidden="true">
          <span>{ADMIN_LIST.heads.doc}</span>
          <span>{ADMIN_LIST.heads.industry}</span>
          <span>{ADMIN_LIST.heads.state}</span>
          <span>{ADMIN_LIST.heads.read}</span>
        </div>
        {list.map((d) => {
          const reasons = why(d);
          return (
            <details key={d.id} id={`doc-${d.id}`} open={reasons.length > 0 || pid === d.id}>
              <summary className="admin-row">
                <span className="who">
                  <b className="name">{d.company}</b>
                  <span className="kind">
                    {d.doc_type ? kindWords(d.doc_type) : ADMIN_LIST.notSorted}{" "}
                    · {host(d.url)}
                    {version.line(d.id) && <> · {version.line(d.id)}</>}
                  </span>
                  {reasons.length > 0 && (
                    <span className="why">{reasons.join(" · ")}</span>
                  )}
                </span>
                <span className="ind">
                  {d.industry ?? ADMIN_LIST.noIndustry}
                </span>
                <span className="st">
                  {busyNow(d) ? (
                    <b>{READING_NOW}</b>
                  ) : waiting.includes(d) ? (
                    "Not published"
                  ) : d.same_as ? (
                    ADMIN_REPEAT.state
                  ) : (
                    (STATES[d.status] ?? d.status)
                  )}
                </span>
                <span className="when">
                  {d.read_at ? shortDate(d.read_at) : ""}
                </span>
                <svg
                  className="chev"
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  aria-hidden="true"
                >
                  <polyline
                    points="3,6 8,11 13,6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                </svg>
              </summary>
              <div className="admin-body">
                <div className="side">
                  <a
                    className="url"
                    href={d.url}
                    title={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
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
                  {d.status === "done" && d.checked_at && (
                    <form action={removeCheck} className="admin-check">
                      <input type="hidden" name="id" value={d.id} />
                      <span className="note">
                        {ADMIN_CHECK.done(shortDate(d.checked_at))}
                        {d.checked_by_name ? ` ${ADMIN_CHECK.by(d.checked_by_name)}` : ""}
                      </span>
                      <button type="submit" className="link">
                        {ADMIN_CHECK.remove}
                      </button>
                    </form>
                  )}
                  {d.status === "done" && !d.checked_at && (
                    // Closed until someone has checked the reading and opens it to say so.
                    <details className="admin-check">
                      <summary>{ADMIN_CHECK.mark}</summary>
                      <form action={markChecked}>
                        <input type="hidden" name="id" value={d.id} />
                        <label className="attest">
                          <input type="checkbox" name="attest" value="yes" required />
                          <span>{ADMIN_CHECK.attest}</span>
                        </label>
                        <label className="someone">
                          {ADMIN_CHECK.someone}
                          <input type="text" name="name" maxLength={80} />
                        </label>
                        <button type="submit" className="btn">
                          {ADMIN_CHECK.mark}
                        </button>
                      </form>
                    </details>
                  )}
                  {d.error ? <span className="note">{d.error}</span> : null}
                  {d.same_as && (
                    <span className="note">
                      {ADMIN_REPEAT.note((docs ?? []).find((o) => o.id === d.same_as)?.company ?? "another")}
                    </span>
                  )}
                  {heldBySystem(d) && (
                    <span className="note">
                      {ADMIN_HELD_KIND.kinds[d.kind as (typeof SUB_KINDS)[number]]}
                      {d.kind_quote && <q>{d.kind_quote}</q>}
                    </span>
                  )}
                  {heldBySystem(d) && d.held_from && (
                    <form action={showAnyway}>
                      <input type="hidden" name="id" value={d.id} />
                      <button type="submit" className="link">
                        {ADMIN_HELD_KIND.show}
                      </button>
                    </form>
                  )}
                  {d.status === "failed" && !d.same_as && (
                    <Link href={`/admin?url=${encodeURIComponent(d.url)}#paste`}>
                      Paste the text by hand instead
                    </Link>
                  )}
                  {raised.includes(d) && (
                    <span className="note">{RECOURSE_MARKER}</span>
                  )}
                  {d.region_flag && (
                    <span className="note">
                      {d.region_flag}
                      {d.region_quote && <q>{d.region_quote}</q>}
                      <Lean lean={regionLean(d.region_flag, d.region_suggested)} />
                    </span>
                  )}
                  {d.parent_flag && (
                    <span className="note">
                      {d.parent_flag}
                      {d.parent_quote && <q>{d.parent_quote}</q>}
                      <Lean lean={parentLean(d.parent_flag, d.parent_suggested)} />
                    </span>
                  )}
                  {waiting.includes(d) && d.paste_count > 0 && (
                    <form action={comparePasted} className="publish compare">
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="read_at" value={d.read_at} />
                      <span className="note">{ADMIN_COMPARE.note}</span>
                      {pid === d.id && typeof problem === "string" && !industryProblem && (
                        <span className="problem" role="alert">{ADMIN_PROBLEMS[problem] ?? "Something went wrong. Try again."}</span>
                      )}
                      {pid === d.id && compared === "0" && (
                        <span className="problem" role="alert">
                          {ADMIN_COMPARE.failed(counts[0], counts[1], sentencesNeeded(counts[1]), counts[2], counts[3]).join(" ")}
                        </span>
                      )}
                      <textarea name="text" rows={4} required aria-label={ADMIN_COMPARE.label} placeholder={ADMIN_COMPARE.label} />
                      <PendingButton label={ADMIN_COMPARE.button} busy={ADMIN_COMPARE.busy} />
                    </form>
                  )}
                  {waiting.includes(d) && d.paste_count === 0 && (
                    <form action={publishDoc} className="publish">
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="read_at" value={d.read_at} />
                      <span className="note">{heldLine(d, docs ?? [])}</span>
                      <PendingButton label="Publish" busy={BUSY.publish} />
                    </form>
                  )}
                  <div className="acts">
                    {!busyNow(d) && (
                      <form action={readAgain}>
                        <input type="hidden" name="id" value={d.id} />
                        <ConfirmButton
                          label="Read again"
                          busy="Starting…"
                          question={ADMIN_CONFIRM.readAgain(d.company)}
                        />
                      </form>
                    )}
                    <form action={removeDoc}>
                      <input type="hidden" name="id" value={d.id} />
                      <ConfirmButton
                        label="Remove"
                        busy="Removing…"
                        question={ADMIN_CONFIRM.remove(d.company)}
                      />
                    </form>
                  </div>
                </div>
                <div className="facts-form">
                  <form action={setIndustry}>
                    <input type="hidden" name="id" value={d.id} />
                    <label htmlFor={`industry-${d.id}`}>Industry</label>
                    <select
                      id={`industry-${d.id}`}
                      name="industry"
                      defaultValue={d.industry ?? ""}
                    >
                      {!d.industry && <option value="">Not set</option>}
                      {ADMIN_INDUSTRIES.map((i) => (
                        <option key={i} value={i}>
                          {i}
                          {isHidden(i) ? " (hidden)" : ""}
                        </option>
                      ))}
                    </select>
                    <PendingButton
                      className="link"
                      label="Save"
                      busy={BUSY.save}
                    />
                    {/* The reason has a row of its own, under the industry, so it reads as a field to fill (31 Dec 2026). */}
                    {isSignedInOnly(d.industry) && (
                      <>
                        <label htmlFor={`reason-${d.id}`}>{ADMIN_INDUSTRY.reason}</label>
                        <input
                          id={`reason-${d.id}`}
                          className="span"
                          name="reason"
                          maxLength={140}
                          placeholder={ADMIN_INDUSTRY.reasonHint}
                        />
                      </>
                    )}
                    {pid === d.id && typeof problem === "string" && industryProblem && (
                      <span className="problem span" role="alert">{ADMIN_PROBLEMS[problem] ?? "Something went wrong. Try again."}</span>
                    )}
                    {d.industry_suggested && <span className="note span">{ADMIN_INDUSTRY.suggested(d.industry_suggested)}</span>}
                    {d.industry_reason && d.industry_set_at && (
                      <span className="note span">{ADMIN_INDUSTRY.moved(shortDate(d.industry_set_at), d.industry_reason)}</span>
                    )}
                  </form>
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <label htmlFor={`company-${d.id}`}>Name</label>
                    <input
                      id={`company-${d.id}`}
                      name="company"
                      defaultValue={d.company}
                      required
                      maxLength={60}
                    />
                    <PendingButton
                      className="link"
                      label="Save"
                      busy={BUSY.save}
                    />
                  </form>
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <label htmlFor={`parent-${d.id}`}>Parent</label>
                    <input
                      id={`parent-${d.id}`}
                      name="parent"
                      defaultValue={d.parent ?? d.parent_suggested ?? ""}
                      placeholder="None"
                      maxLength={80}
                      className={d.parent_suggested ? "suggested" : undefined}
                    />
                    <Decide lean={parentLean(d.parent_flag, d.parent_suggested)} />
                  </form>
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <label htmlFor={`applies-${d.id}`}>
                      {ADMIN_APPLIES_TO.label}
                    </label>
                    <input
                      id={`applies-${d.id}`}
                      name="applies_to"
                      defaultValue={d.applies_to ?? d.region_suggested ?? ""}
                      placeholder={ADMIN_APPLIES_TO.empty}
                      maxLength={40}
                      className={d.region_suggested ? "suggested" : undefined}
                    />
                    <Decide lean={regionLean(d.region_flag, d.region_suggested)} />
                  </form>
                  <form action={setFacts}>
                    <input type="hidden" name="id" value={d.id} />
                    <label htmlFor={`effective-${d.id}`}>In force from</label>
                    <input
                      id={`effective-${d.id}`}
                      name="effective_on"
                      type="date"
                      defaultValue={d.effective_on ?? ""}
                    />
                    <PendingButton
                      className="link"
                      label="Save"
                      busy={BUSY.save}
                    />
                  </form>
                  {d.status === "done" && sameKind(d).length > 0 && (
                    <form action={setFacts}>
                      <input type="hidden" name="id" value={d.id} />
                      <label htmlFor={`replaces-${d.id}`}>Replaces</label>
                      <select
                        id={`replaces-${d.id}`}
                        name="replaces"
                        defaultValue={d.replaces ?? ""}
                      >
                        <option value="">Nothing</option>
                        {sameKind(d).map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.url}
                          </option>
                        ))}
                      </select>
                      <PendingButton
                        className="link"
                        label="Save"
                        busy={BUSY.save}
                      />
                    </form>
                  )}
                </div>
              </div>
            </details>
          );
        })}
      </div>
    );
  }
}

// The AI's suggestion fills the field, marked, for a person to accept as it is, change, or reject. The way it leans is
// the main button; the other stays a plain link. With no suggestion, Save.
function Decide({ lean }: { lean: LeanWay | null }) {
  // A field the text names no place for leans to saving it empty: Save is the main button.
  if (!lean || lean === "empty")
    return <PendingButton className={lean ? "btn small" : "link"} label="Save" busy={BUSY.save} />;
  const look = (way: LeanWay) => (way === lean ? "btn small" : "link");
  return (
    <span className="decide">
      <PendingButton className={look("accept")} label={ADMIN_SUGGESTED.accept} busy={BUSY.save} />
      <PendingButton className={look("reject")} label={ADMIN_SUGGESTED.reject} busy={BUSY.save} name="reject" value="1" />
    </span>
  );
}

// One line under a held note: which way it leans, and what to look for in the quote.
function Lean({ lean }: { lean: LeanWay | null }) {
  return lean ? <span className="lean">{ADMIN_SUGGESTED.lean[lean]}</span> : null;
}

// The site's own name, without "www.", for the closed line.
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Singapore",
  });

// An add-on's score with the points it leaves unsaid taken from the documents it names (the PO, 27 Dec 2026). For
// admins to check the rule against both documents' quotes. Nothing here is public or ranked.
function AddOnPreview({ d, docs }: { d: WithPoints; docs: WithPoints[] }) {
  const p = preview(d, docs);
  if (!p.parents.length) return null;
  const name = (x: WithPoints) => labelOf(x);
  return (
    <details className="addon-preview">
      <summary>{ADMIN_PREVIEW.summary(p.alone.value.toFixed(1), p.filled.value.toFixed(1))}</summary>
      <p className="small">{ADMIN_PREVIEW.note}</p>
      {p.differs.length > 0 && <p className="small">{ADMIN_PREVIEW.differs(p.differs.join(", "))}</p>}
      <table>
        <thead>
          <tr>
            {ADMIN_PREVIEW.head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.points.map((x) => (
            <tr key={x.n}>
              <td>
                {x.n} {POINTS[x.n - 1].short}
              </td>
              <td>{labelWords(x.own, x.n)}</td>
              <td>{labelWords(x.label, x.n)}</td>
              <td>{x.from ? <Link href={`/d/${x.from.slug}`} target="_blank">{name(x.from)}</Link> : x.own === "X" ? "" : ADMIN_PREVIEW.own}</td>
              <td>
                {x.others.map((o) => `${name(o.doc)}: ${labelWords(o.label, x.n)}`).join("; ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
