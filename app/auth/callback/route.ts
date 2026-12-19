import { NextResponse, type NextRequest } from "next/server";
import { RESET_COOKIE, RESET_MINUTES, safeNext } from "@/lib/signup";
import { visitorClient } from "@/lib/supabase/server";

// Where the links in our emails land: confirming an account, or resetting a password. Supabase has already checked the
// link; here the browser that asked for it gets its session. Opened in another browser, the email is still confirmed,
// so the person is sent to sign in.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const reset = safeNext(url.searchParams.get("next")) === "/account/reset";
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));
  if (!code) return to(reset ? "/sign-in/forgot?problem=expired" : "/sign-in?problem=link");
  const supabase = await visitorClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return to(reset ? "/sign-in/forgot?problem=expired" : "/sign-in?problem=confirmed");
  if (!reset) return to("/");
  // Only a session that came from a reset link may set a password without the current one, and only for a while.
  const response = to("/account/reset");
  response.cookies.set(RESET_COOKIE, data.user.id, { httpOnly: true, secure: true, sameSite: "lax", path: "/account", maxAge: RESET_MINUTES * 60 });
  return response;
}
