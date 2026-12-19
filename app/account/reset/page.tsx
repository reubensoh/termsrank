import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCOUNT, RESET } from "@/lib/copy";
import { MIN_PASSWORD } from "@/lib/passwords";
import { RESET_COOKIE } from "@/lib/signup";
import { getViewer } from "@/lib/supabase/server";
import { resetPassword } from "./actions";

const PROBLEMS: Record<string, string> = { short: ACCOUNT.short, match: ACCOUNT.match, failed: ACCOUNT.failed };

export const metadata = { title: RESET.title };

export default async function Page({ searchParams }: PageProps<"/account/reset">) {
  const viewer = await getViewer();
  if (!viewer || (await cookies()).get(RESET_COOKIE)?.value !== viewer.id) redirect("/sign-in/forgot?problem=expired");
  const { problem } = await searchParams;
  const line = typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;
  return (
    <form className="form" action={resetPassword}>
      <h1>{RESET.heading}</h1>
      {line && (
        <p className="problem" role="alert">
          {line}
        </p>
      )}
      <input type="email" name="username" autoComplete="username" value={viewer.email} readOnly hidden />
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
