import { redirect } from "next/navigation";
import { ACCOUNT, ACCOUNT_CHECK } from "@/lib/copy";
import { MIN_PASSWORD } from "@/lib/passwords";
import { getViewer } from "@/lib/supabase/server";
import { changePassword } from "./actions";

const PROBLEMS: Record<string, string> = {
  short: ACCOUNT.short,
  match: ACCOUNT.match,
  current: ACCOUNT_CHECK.wrong,
  failed: ACCOUNT.failed,
};

export const metadata = { title: ACCOUNT.title };

export default async function Page({ searchParams }: PageProps<"/account">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  const { problem, done } = await searchParams;
  const line = typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;
  return (
    <form className="form" action={changePassword}>
      <h1>{ACCOUNT.title}</h1>
      <h2 className="sub">{ACCOUNT.heading}</h2>
      {done === "1" && !line && (
        <p className="problem" role="status">
          {ACCOUNT.done}
        </p>
      )}
      {line && (
        <p className="problem" role="alert">
          {line}
        </p>
      )}
      {/* Lets password managers save the new password against the right account. */}
      <input type="email" name="username" autoComplete="username" value={viewer.email} readOnly hidden />
      <label htmlFor="current">{ACCOUNT_CHECK.current}</label>
      <input id="current" name="current" type="password" required autoComplete="current-password" />
      <label htmlFor="password">{ACCOUNT.newPassword}</label>
      <input id="password" name="password" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
      <label htmlFor="again">{ACCOUNT.again}</label>
      <input id="again" name="again" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" />
      <div className="row">
        <button className="btn">{ACCOUNT.save}</button>
      </div>
    </form>
  );
}
