// The secret key lives here: a client component that imports this file fails the build (security audit 18).
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

// Acts as the visitor. Row level security applies.
export async function visitorClient() {
  const jar = await cookies();
  return createServerClient(URL, PUB, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Called from a page render; the proxy refreshes the session instead.
        }
      },
    },
  });
}

// Acts as someone signed out, whoever is asking. Row level security applies.
export function publicClient() {
  return createClient(URL, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Server only. Skips row level security. Never import into client code.
export function serverClient() {
  return createClient(URL, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Who is asking, once per request: every part of a page that asks shares the one answer.
export const getViewer = cache(async () => {
  const supabase = await visitorClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  // Whether they are an admin, and whether they ticked 18 or over, both at once.
  const [{ data: row }, { data: tick }] = await Promise.all([
    supabase.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle(),
    supabase.from("over_18").select("user_id").eq("user_id", data.user.id).maybeSingle(),
  ]);
  return { id: data.user.id, email: data.user.email ?? "", isAdmin: !!row, over18: !!tick };
});
