// Signing up and resetting a password: the pieces the pages, actions and the email link route share.

// Set by the reset link's landing, for the account the link was for. Only then may a password be set without the
// current one, and only for this long.
export const RESET_COOKIE = "tr_reset";
export const RESET_MINUTES = 15;

// Where a link may send someone after it lands: only our own pages we name, never another site.
// A document's own page is allowed too, so someone who chose a site to paste lands back on it once signed in (the PO,
// 23 Dec 2026). Only a plain /d/ path: no other host, no query, no #part.
const NEXT = ["/account/reset"];
const DOC_PAGE = /^\/d\/[a-z0-9][a-z0-9.-]{0,200}$/i;
export const safeNext = (next: string | null | undefined) => (next && (NEXT.includes(next) || DOC_PAGE.test(next)) ? next : null);
// The sign-up and sign-in addresses that carry it on.
export const withNext = (path: string, next: string | null | undefined) => {
  const safe = safeNext(next);
  return safe ? `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(safe)}` : path;
};

// What the sign-in page says when Supabase turns a sign-up down.
export function signUpProblem(code: string | undefined) {
  if (code === "signup_disabled" || code === "email_provider_disabled") return "signup";
  if (code === "weak_password") return "weak";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return "many";
  return "failed";
}
