"use server";

import { redirect } from "next/navigation";
import { MIN_PASSWORD } from "@/lib/passwords";
import { visitorClient } from "@/lib/supabase/server";

// A signed-in person replaces their password. They must give the current one, so a live session alone
// (an unattended browser, a copied cookie) cannot lock the owner out. Supabase Auth holds passwords;
// we never log or store them.
export async function changePassword(form: FormData) {
  const supabase = await visitorClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  const email = data.user.email;
  if (!email) redirect("/account?problem=failed");

  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  if (password.length < MIN_PASSWORD) redirect("/account?problem=short");
  if (password !== again) redirect("/account?problem=match");

  const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current });
  if (wrong) redirect("/account?problem=current");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/account?problem=failed");
  redirect("/account?done=1");
}
