import Link from "next/link";
import { ACCOUNT, BUSY, SIGNUP, SIGNUP_CLOSED, SIGNUP_PAGE } from "@/lib/copy";
import { MIN_PASSWORD } from "@/lib/passwords";
import { PasswordPair } from "@/app/_ui/password-pair";
import { PendingButton } from "@/app/_ui/pending-button";
import { signUp } from "../sign-in/actions";
import { safeNext, withNext } from "@/lib/signup";
import { Captcha } from "@/app/_ui/captcha";

const PROBLEMS: Record<string, string> = {
  signup: SIGNUP_CLOSED,
  weak: SIGNUP.weak,
  match: ACCOUNT.match,
  many: SIGNUP.tooMany,
  failed: SIGNUP.failed,
};

export const metadata = { title: SIGNUP_PAGE.heading, robots: { index: false } };

// Creating an account, on a page of its own: people expect one, and it can say what a password needs.
export default async function Page({ searchParams }: PageProps<"/sign-up">) {
  const { problem, next } = await searchParams;
  const back = safeNext(typeof next === "string" ? next : null);
  const said = typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;
  return (
    <form className="form" action={signUp}>
      <h1>{SIGNUP_PAGE.heading}</h1>
      <p>Your first three readings are free.</p>
      {said && (
        <p className="problem" role="alert">
          {said}
        </p>
      )}
      {back && <input type="hidden" name="next" value={back} />}
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" />
      <PasswordPair min={MIN_PASSWORD} hint={SIGNUP_PAGE.hint} labels={{ password: SIGNUP_PAGE.password, again: ACCOUNT.again, match: ACCOUNT.match }} />
      <Captcha />
      <div className="row">
        <PendingButton label="Create account" busy={BUSY.signUp} />
      </div>
      <p className="small">
        {SIGNUP.consent[0]} <Link href="/terms">{SIGNUP.consent[1]}</Link> {SIGNUP.consent[2]} <Link href="/privacy">{SIGNUP.consent[3]}</Link>.
      </p>
      <p className="small">We keep your email only to sign you in.</p>
      <p className="small">
        <Link href={withNext("/sign-in", back)}>{SIGNUP_PAGE.toSignIn}</Link>
      </p>
    </form>
  );
}
