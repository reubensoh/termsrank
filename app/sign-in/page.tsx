import Link from "next/link";
import { ACCOUNT_PAGE, AFTER_LINK, BUSY, SIGNUP, SIGNUP_CLOSED, SIGNUP_PAGE } from "@/lib/copy";
import { PendingButton } from "@/app/_ui/pending-button";
import { signIn } from "./actions";
import { safeNext, withNext } from "@/lib/signup";
import { Captcha } from "@/app/_ui/captcha";

const PROBLEMS: Record<string, string> = {
  wrong: "That email and password did not match.",
  signup: SIGNUP_CLOSED,
  confirm: SIGNUP.confirm,
  confirmed: SIGNUP.confirmed,
  link: SIGNUP.link,
  needed: AFTER_LINK.signIn, // Signed by the PO, 27 Dec 2026
  deleted: ACCOUNT_PAGE.deleted,
};

export const metadata = { title: "Sign in", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  const { problem, next } = await searchParams;
  const back = safeNext(typeof next === "string" ? next : null);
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
    <form className="form" action={signIn}>
      <h1>Sign in</h1>
      <p>Your first three readings are free.</p>
      {said && <p className="problem" role="alert">{PROBLEMS[said]}</p>}
      {back && <input type="hidden" name="next" value={back} />}
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" required minLength={8} autoComplete="current-password" />
      <Captcha />
      <div className="row">
        <PendingButton label="Sign in" busy={BUSY.signIn} />
      </div>
      <p className="small">
        <Link href="/sign-in/forgot">{SIGNUP.forgot}</Link>
      </p>
      {!made && (
        <p className="small">
          <Link href={withNext("/sign-up", back)}>{SIGNUP_PAGE.toSignUp}</Link>
        </p>
      )}
      <p className="small">We keep your email only to sign you in.</p>
    </form>
  );
}
