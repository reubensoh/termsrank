"use server";

import { redirect } from "next/navigation";
import { stopByToken } from "@/lib/stop-emails";
import { serverClient } from "@/lib/supabase/server";

// The stop page's button. No sign in: the token in the email's link is enough, and it only ever turns emails off.
export async function stopEmails(form: FormData) {
  const stopped = await stopByToken(serverClient(), form.get("t"));
  redirect(stopped ? "/email/stop?done=1" : "/email/stop?gone=1");
}
