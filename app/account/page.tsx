import Link from "next/link";
import { redirect } from "next/navigation";
import { ACCOUNT, ACCOUNT_CHECK, ACCOUNT_PAGE, BUSY, LIVE_EMAIL, OVER_18 } from "@/lib/copy";
import { MIN_PASSWORD } from "@/lib/passwords";
import { PasswordPair } from "@/app/_ui/password-pair";
import { PendingButton } from "@/app/_ui/pending-button";
import { ConfirmButton } from "@/app/_ui/confirm-button";
import { AutoCheck } from "@/app/_ui/auto-check";
import { freeReadingsLeft, freeReadingsOf } from "@/lib/allowance";
import { kindWords } from "@/lib/league";
import type { DocType } from "@/lib/questions";
import { ADDED_COLUMNS, ADDED_SHOWN, addedIndustry, addedOn, addedState, type Added } from "@/lib/account";
import { seesAdult } from "@/lib/industries";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { changePassword, deleteAccount, setOver18, setReadingEmails } from "./actions";

// What each part's form sends back, shown beside that part (where the page lands), not at the top.
const PASSWORD_PROBLEMS: Record<string, string> = {
  short: ACCOUNT.short,
  match: ACCOUNT.match,
  current: ACCOUNT_CHECK.wrong,
  failed: ACCOUNT.failed,
};
const DATA_PROBLEMS: Record<string, string> = {
  admin: ACCOUNT_PAGE.admin,
  "delete-current": ACCOUNT_CHECK.wrong,
  "delete-failed": ACCOUNT_PAGE.failed,
};
export const metadata = { title: ACCOUNT.title, robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/account">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  const { problem, done, all, saved } = await searchParams;
  const said = (table: Record<string, string>) => (typeof problem === "string" && Object.hasOwn(table, problem) ? table[problem] : null);
  const passwordLine = said(PASSWORD_PROBLEMS);
  const dataLine = said(DATA_PROBLEMS);
  const adult = seesAdult(viewer);

  const db = serverClient();
  const [left, limit, { data: rows, count }, { data: asked }] = await Promise.all([
    freeReadingsLeft(db, viewer),
    freeReadingsOf(db, viewer),
    db
      .from("documents")
      .select(ADDED_COLUMNS, { count: "exact" })
      .eq("created_by", viewer.id)
      .order("created_at", { ascending: false })
      .limit(all === "1" ? 500 : ADDED_SHOWN),
    db.from("reading_emails").select("user_id").eq("user_id", viewer.id).maybeSingle(),
  ]);
  const added = (rows ?? []) as Added[];
  const total = count ?? added.length;

  return (
    <div className="account">
      <h1>{ACCOUNT.title}</h1>

      <section className="sec" id="readings">
        <h2>{ACCOUNT_PAGE.readings}</h2>
        {left === null || limit === null ? (
          <p>{ACCOUNT_PAGE.noLimit}</p>
        ) : (
          <>
            <p className="big">{ACCOUNT_PAGE.left(left, limit)}</p>
            <p className="small">{ACCOUNT_PAGE.counts}</p>
          </>
        )}
      </section>

      <section className="sec" id="added">
        <h2>{ACCOUNT_PAGE.added}</h2>
        {added.length === 0 ? (
          <p>{ACCOUNT_PAGE.none}</p>
        ) : (
          <ul className="added">
            {added.map((d) => {
              const state = addedState(d, adult);
              const what = [addedIndustry(d), d.doc_type ? kindWords(d.doc_type as DocType) : null].filter(Boolean).join(" · ");
              return (
                <li key={d.id}>
                  <span className="who">
                    {state.link ? <Link href={`/d/${d.slug}`}>{d.company}</Link> : <b>{d.company}</b>}
                    <i>{what}</i>
                  </span>
                  <span className="state">
                    <span>
                      {state.words}
                      {state.paste && (
                        <>
                          {" · "}
                          <Link href={`/d/${d.slug}`}>{ACCOUNT_PAGE.paste}</Link>
                        </>
                      )}
                    </span>
                    <i>{addedOn(d.created_at)}</i>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {total > ADDED_SHOWN && (
          <p className="small">
            {all === "1" ? <Link href="/account#added">{ACCOUNT_PAGE.fewer}</Link> : <Link href="/account?all=1#added">{ACCOUNT_PAGE.all(total)}</Link>}
          </p>
        )}
      </section>

      <section className="sec" id="sign-in">
        <h2>{ACCOUNT_PAGE.signIn}</h2>
        <p>
          {ACCOUNT_PAGE.email}: <b>{viewer.email}</b>
        </p>
        <form className="form" action={changePassword}>
          <h3 className="sub">{ACCOUNT.heading}</h3>
          {done === "1" && !passwordLine && (
            <p className="problem" role="status">
              {ACCOUNT.done}
            </p>
          )}
          {passwordLine && (
            <p className="problem" role="alert">
              {passwordLine}
            </p>
          )}
          {/* Lets password managers save the new password against the right account. */}
          <input type="email" name="username" autoComplete="username" value={viewer.email} readOnly hidden />
          <label htmlFor="current">{ACCOUNT_CHECK.current}</label>
          <input id="current" name="current" type="password" required autoComplete="current-password" />
          <PasswordPair min={MIN_PASSWORD} labels={{ password: ACCOUNT.newPassword, again: ACCOUNT.again, match: ACCOUNT.match }} />
          <div className="row">
            <PendingButton label={ACCOUNT.save} busy={BUSY.save} />
          </div>
        </form>
      </section>

      <section className="sec" id="see">
        <h2>{OVER_18.heading}</h2>
        {viewer.isAdmin ? (
          <p>{OVER_18.admin}</p>
        ) : (
          <form className="form tick" action={setOver18}>
            <AutoCheck name="over18" label={OVER_18.label} checked={viewer.over18} save={OVER_18.save} />
            {saved === "see" && problem !== "see" && (
              <p className="problem" role="status">
                {OVER_18.saved}
              </p>
            )}
            {problem === "see" && (
              <p className="problem" role="alert">
                {OVER_18.failed}
              </p>
            )}
          </form>
        )}
      </section>

      <section className="sec" id="emails">
        <h2>{LIVE_EMAIL.heading}</h2>
        <form className="form tick" action={setReadingEmails}>
          <AutoCheck name="emails" label={LIVE_EMAIL.label} checked={!!asked} save={OVER_18.save} />
          <p className="small">{LIVE_EMAIL.scope}</p>
          {saved === "emails" && problem !== "emails" && (
            <p className="problem" role="status">
              {OVER_18.saved}
            </p>
          )}
          {problem === "emails" && (
            <p className="problem" role="alert">
              {OVER_18.failed}
            </p>
          )}
        </form>
      </section>

      <section className="sec" id="data">
        <h2>{ACCOUNT_PAGE.data}</h2>
        {dataLine && (
          <p className="problem" role="alert">
            {dataLine}
          </p>
        )}
        {viewer.isAdmin ? (
          <p>{ACCOUNT_PAGE.admin}</p>
        ) : (
          <form className="form" action={deleteAccount}>
            <p>{ACCOUNT_PAGE.deleteLines.join(" ")}</p>
            <label htmlFor="delete-current">{ACCOUNT_PAGE.password}</label>
            <input id="delete-current" name="current" type="password" required autoComplete="current-password" />
            <div className="row">
              <ConfirmButton label={ACCOUNT_PAGE.deleteButton} busy={ACCOUNT_PAGE.deleting} question={ACCOUNT_PAGE.deleteQuestion} className="btn quiet" />
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
