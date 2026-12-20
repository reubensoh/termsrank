"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MIN_PASSWORD } from "@/lib/passwords";
import { RESET_COOKIE, signUpProblem } from "@/lib/signup";
import { siteUrl } from "@/lib/site-url";
import { visitorClient } from "@/lib/supabase/server";

function fields(form: FormData) {
  return {
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  };
}

export async function signIn(form: FormData) {
  const supabase = await visitorClient();
  const { error } = await supabase.auth.signInWithPassword(fields(form));
  if (error) redirect("/sign-in?problem=wrong");
  redirect("/");
}

// Supabase sends a link to confirm the email before the account can sign in. An email that already has an account
// gets the same answer, so the form never says who has one.
export async function signUp(form: FormData) {
  const { email, password } = fields(form);
  if (password.length < MIN_PASSWORD) redirect("/sign-up?problem=weak");
  if (form.has("again") && String(form.get("again")) !== password) redirect("/sign-up?problem=match");
  const supabase = await visitorClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${siteUrl()}/auth/callback` } });
  if (error) redirect(`/sign-up?problem=${signUpProblem(error.code)}`);
  if (!data.session) redirect("/sign-in?problem=confirm");
  redirect("/");
}

// Always the same answer, whether or not the email has an account.
export async function sendReset(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  if (email) {
    const supabase = await visitorClient();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/callback?next=/account/reset` });
  }
  redirect("/sign-in/forgot?sent=1");
}

export async function signOut() {
  const supabase = await visitorClient();
  await supabase.auth.signOut();
  (await cookies()).delete({ name: RESET_COOKIE, path: "/account" });
  redirect("/");
}
