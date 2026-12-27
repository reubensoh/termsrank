import Script from "next/script";
import { captchaKey } from "@/lib/captcha";

// Cloudflare's robot check, only when the site key is set (lib/captcha.ts). Otherwise nothing renders or loads.
export function Captcha() {
  const key = captchaKey();
  if (!key) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
      <div className="cf-turnstile" data-sitekey={key} data-theme="auto" data-size="flexible" />
    </>
  );
}
