"use server";

import { redirect } from "next/navigation";
import { MIN_PASSWORD } from "@/lib/passwords";
import { visitorClient } from "@/lib/supabase/server";

// A signed-in person replaces their password. Supabase Auth holds it; we never log or store it.
export async function changePassword(form: FormData) {
  const supabase = await visitorClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");

  const password = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  if (password.length < MIN_PASSWORD) redirect("/account?problem=short");
  if (password !== again) redirect("/account?problem=match");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/account?problem=failed");
  redirect("/account?done=1");
}
