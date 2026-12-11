import { redirect } from "next/navigation";
import { ACCOUNT } from "@/lib/copy";
import { getViewer } from "@/lib/supabase/server";
import { MIN_PASSWORD } from "@/lib/passwords";
import { changePassword } from "./actions";

const PROBLEMS: Record<string, string> = {
  short: ACCOUNT.short,
  match: ACCOUNT.match,
  failed: ACCOUNT.failed,
};

export const metadata = { title: ACCOUNT.title };

export default async function Page({ searchParams }: PageProps<"/account">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  const { problem, done } = await searchParams;
  return (
    <form className="form" action={changePassword}>
      <h1>{ACCOUNT.title}</h1>
      <h2 className="sub">{ACCOUNT.heading}</h2>
      {done && <p className="problem">{ACCOUNT.done}</p>}
      {typeof problem === "string" && PROBLEMS[problem] && <p className="problem">{PROBLEMS[problem]}</p>}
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
