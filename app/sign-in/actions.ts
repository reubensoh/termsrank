"use server";

import { redirect } from "next/navigation";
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

export async function signUp(form: FormData) {
  const supabase = await visitorClient();
  const { data, error } = await supabase.auth.signUp(fields(form));
  if (error) redirect("/sign-in?problem=signup");
  if (!data.session) redirect("/sign-in?problem=confirm");
  redirect("/");
}

export async function signOut() {
  const supabase = await visitorClient();
  await supabase.auth.signOut();
  redirect("/");
}
