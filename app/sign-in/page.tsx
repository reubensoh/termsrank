import { SIGNUP_CLOSED } from "@/lib/copy";
import { signIn, signUp } from "./actions";

const PROBLEMS: Record<string, string> = {
  wrong: "That email and password did not match.",
  signup: SIGNUP_CLOSED,
  confirm: "Check your email to confirm, then sign in.",
  needed: "Sign in to read a new link. It is free.",
};

export const metadata = { title: "Sign in" };

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  const { problem } = await searchParams;
  return (
    <form className="form">
      <h1>Sign in</h1>
      <p>Sign in to read three new links a day.</p>
      {typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) && <p className="problem" role="alert">{PROBLEMS[problem]}</p>}
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" required minLength={8} autoComplete="current-password" />
      <div className="row">
        <button className="btn" formAction={signIn}>Sign in</button>
        <button className="btn ghost" formAction={signUp}>Create account</button>
      </div>
      <p className="small">We keep your email only to sign you in.</p>
    </form>
  );
}
