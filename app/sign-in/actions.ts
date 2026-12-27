"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { captchaToken } from "@/lib/captcha";
import { MIN_PASSWORD } from "@/lib/passwords";
import { RESET_COOKIE, safeNext, signUpProblem, withNext } from "@/lib/signup";
import { siteUrl } from "@/lib/site-url";
import { visitorClient } from "@/lib/supabase/server";

function fields(form: FormData) {
  return {
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  };
}

export async function signIn(form: FormData) {
  const next = safeNext(String(form.get("next") ?? ""));
  const supabase = await visitorClient();
  const { error } = await supabase.auth.signInWithPassword({ ...fields(form), options: { captchaToken: captchaToken(form) } });
  if (error) redirect(withNext("/sign-in?problem=wrong", next));
  redirect(next ?? "/");
}

// Supabase sends a link to confirm the email before the account can sign in. An email that already has an account
// gets the same answer, so the form never says who has one.
export async function signUp(form: FormData) {
  const { email, password } = fields(form);
  // The site they chose to paste, if any: the confirm link brings them back to it (the PO, 23 Dec 2026).
  const next = safeNext(String(form.get("next") ?? ""));
  if (password.length < MIN_PASSWORD) redirect(withNext("/sign-up?problem=weak", next));
  if (form.has("again") && String(form.get("again")) !== password) redirect(withNext("/sign-up?problem=match", next));
  const supabase = await visitorClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: withNext(`${siteUrl()}/auth/callback`, next), captchaToken: captchaToken(form) } });
  if (error) redirect(withNext(`/sign-up?problem=${signUpProblem(error.code)}`, next));
  if (!data.session) redirect("/sign-in?problem=confirm");
  redirect(next ?? "/");
}

// Always the same answer, whether or not the email has an account.
export async function sendReset(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  if (email) {
    const supabase = await visitorClient();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/callback?next=/account/reset`, captchaToken: captchaToken(form) });
  }
  redirect("/sign-in/forgot?sent=1");
}

export async function signOut() {
  const supabase = await visitorClient();
  await supabase.auth.signOut();
  (await cookies()).delete({ name: RESET_COOKIE, path: "/account" });
  redirect("/");
}
