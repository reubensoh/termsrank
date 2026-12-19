"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MIN_PASSWORD } from "@/lib/passwords";
import { RESET_COOKIE } from "@/lib/signup";
import { visitorClient } from "@/lib/supabase/server";

// Sets a new password after a reset link, without the current one. Only within minutes of that link, and only for the
// account the link was for: a live session alone cannot do it (the account page asks for the current password).
export async function resetPassword(form: FormData) {
  const supabase = await visitorClient();
  const { data } = await supabase.auth.getUser();
  const jar = await cookies();
  if (!data.user || jar.get(RESET_COOKIE)?.value !== data.user.id) redirect("/sign-in/forgot?problem=expired");
  const password = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  if (password.length < MIN_PASSWORD) redirect("/account/reset?problem=short");
  if (password !== again) redirect("/account/reset?problem=match");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/account/reset?problem=failed");
  jar.delete({ name: RESET_COOKIE, path: "/account" });
  redirect("/account?done=1");
}
