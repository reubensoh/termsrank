// A robot check on sign-in, sign-up and password reset (security review M1, 26 Dec 2026), with Cloudflare Turnstile
// through Supabase Auth's own CAPTCHA setting. OFF until the PO sets NEXT_PUBLIC_TURNSTILE_SITE_KEY: Cloudflare is a
// new service, and nothing is sent to it until it is cleared. With no key the forms are exactly as before.
//
// To turn it on, in this order: set the site key in Vercel and redeploy; then turn on CAPTCHA in Supabase Auth with
// the secret key. The other way round, every sign-in fails until the deploy lands.
export const captchaKey = (env: Record<string, string | undefined> = process.env) => {
  const k = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return k ? k : null;
};

// The widget puts its token in the form under this name.
export const captchaToken = (form: FormData) => {
  const t = form.get("cf-turnstile-response");
  return typeof t === "string" && t ? t : undefined;
};
