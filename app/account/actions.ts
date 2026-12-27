"use server";

import { redirect } from "next/navigation";
import { deleteUnseen } from "@/lib/delete-unseen";
import { MIN_PASSWORD } from "@/lib/passwords";
import { getViewer, serverClient, visitorClient } from "@/lib/supabase/server";

// Gambling and Adult show only to those who tick 18 or over (the PO, 22 Dec 2026). Ticking keeps the time, never a
// date of birth; unticking deletes it. The answer shows beside the tick.
export async function setOver18(form: FormData) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  const table = serverClient().from("over_18");
  const { error } =
    form.get("over18") === "on"
      ? await table.upsert({ user_id: viewer.id }, { onConflict: "user_id", ignoreDuplicates: true })
      : await table.delete().eq("user_id", viewer.id);
  redirect(error ? "/account?problem=see#see" : "/account?saved=see#see");
}

// A signed-in person asks for, or stops, the email when a reading they added goes live after a wait.
export async function setReadingEmails(form: FormData) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  const table = serverClient().from("reading_emails");
  const { error } =
    form.get("emails") === "on"
      ? await table.upsert({ user_id: viewer.id }, { onConflict: "user_id", ignoreDuplicates: true })
      : await table.delete().eq("user_id", viewer.id);
  redirect(error ? "/account?problem=emails#emails" : "/account?saved=emails#emails");
}

// A signed-in person replaces their password. They must give the current one, so a live session alone
// (an unattended browser, a copied cookie) cannot lock the owner out. Supabase Auth holds passwords;
// we never log or store them.
export async function changePassword(form: FormData) {
  const supabase = await visitorClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  const email = data.user.email;
  if (!email) redirect("/account?problem=failed#sign-in");

  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  if (password.length < MIN_PASSWORD) redirect("/account?problem=short#sign-in");
  if (password !== again) redirect("/account?problem=match#sign-in");

  const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current });
  if (wrong) redirect("/account?problem=current#sign-in");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/account?problem=failed#sign-in");
  redirect("/account?done=1#sign-in");
}

// A signed-in person deletes their own account (the PO, 22 Dec 2026). As with a new password, they must give their
// current one, so a live session alone cannot do it. The documents they added stay on the site with no link to them
// (documents.created_by is set null), and their own allowance goes with the account. Admins cannot do it here.
export async function deleteAccount(form: FormData) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in");
  if (viewer.isAdmin) redirect("/account?problem=admin#data");
  const supabase = await visitorClient();
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: viewer.email, password: String(form.get("current") ?? "") });
  if (wrong) redirect("/account?problem=delete-current#data");
  // Readings only this person can see go first. If that fails, the account stays, so nothing is left unowned.
  const gone = await deleteUnseen(serverClient(), viewer).then(
    () => true,
    () => false,
  );
  if (!gone) redirect("/account?problem=delete-failed#data");
  const { error } = await serverClient().auth.admin.deleteUser(viewer.id);
  if (error) redirect("/account?problem=delete-failed#data");
  await supabase.auth.signOut();
  redirect("/sign-in?problem=deleted");
}
