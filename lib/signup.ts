// Signing up and resetting a password: the pieces the pages, actions and the email link route share.

// Set by the reset link's landing, for the account the link was for. Only then may a password be set without the
// current one, and only for this long.
export const RESET_COOKIE = "tr_reset";
export const RESET_MINUTES = 15;

// Where a link may send someone after it lands: only our own pages we name, never another site.
const NEXT = ["/account/reset"];
export const safeNext = (next: string | null) => (next && NEXT.includes(next) ? next : null);

// What the sign-in page says when Supabase turns a sign-up down.
export function signUpProblem(code: string | undefined) {
  if (code === "signup_disabled" || code === "email_provider_disabled") return "signup";
  if (code === "weak_password") return "weak";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return "many";
  return "failed";
}
