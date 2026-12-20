import Link from "next/link";
import { SIGNUP, SIGNUP_CLOSED } from "@/lib/copy";
import { signIn, signUp } from "./actions";

const PROBLEMS: Record<string, string> = {
  wrong: "That email and password did not match.",
  signup: SIGNUP_CLOSED,
  confirm: SIGNUP.confirm,
  confirmed: SIGNUP.confirmed,
  link: SIGNUP.link,
  weak: SIGNUP.weak,
  many: SIGNUP.tooMany,
  failed: SIGNUP.failed,
  needed: "Sign in to read a new link. It is free.",
};

export const metadata = { title: "Sign in" };

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  const { problem } = await searchParams;
  const said = typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) ? problem : null;
  // Just signed up: the only step left is the email, so the page asks for nothing else.
  if (said === "confirm")
    return (
      <div className="form">
        <h1>Sign in</h1>
        <p className="problem" role="status">{SIGNUP.confirm}</p>
      </div>
    );
  // Just confirmed: the account exists, so the page only signs in.
  const made = said === "confirmed";
  return (
    <form className="form">
      <h1>Sign in</h1>
      <p>Your first three readings are free.</p>
      {said && <p className="problem" role="alert">{PROBLEMS[said]}</p>}
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" required minLength={8} autoComplete="current-password" />
      <div className="row">
        <button className="btn" formAction={signIn}>Sign in</button>
        {!made && <button className="btn ghost" formAction={signUp}>Create account</button>}
      </div>
      <p className="small">
        <Link href="/sign-in/forgot">{SIGNUP.forgot}</Link>
      </p>
      {!made && (
        <p className="small">
          {SIGNUP.consent[0]} <Link href="/terms">{SIGNUP.consent[1]}</Link> {SIGNUP.consent[2]} <Link href="/privacy">{SIGNUP.consent[3]}</Link>.
        </p>
      )}
      <p className="small">We keep your email only to sign you in.</p>
    </form>
  );
}
