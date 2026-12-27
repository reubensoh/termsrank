import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { captchaKey, captchaToken } from "@/lib/captcha";

// Security review M1: a robot check on the auth forms, OFF until Cloudflare is cleared and the PO sets the key.
describe("robot check", () => {
  it("is off with no key, or a blank one", () => {
    expect(captchaKey({})).toBeNull();
    expect(captchaKey({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: "  " })).toBeNull();
    expect(captchaKey({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0xTEST" })).toBe("0xTEST");
  });

  it("reads the widget's token from the form, and sends none when there is none", () => {
    const f = new FormData();
    expect(captchaToken(f)).toBeUndefined();
    f.set("cf-turnstile-response", "tok");
    expect(captchaToken(f)).toBe("tok");
  });

  it("renders nothing and loads no script while off", () => {
    const ui = readFileSync("app/_ui/captcha.tsx", "utf8");
    expect(ui).toContain("if (!key) return null;");
  });

  it("sits on sign-in, sign-up and reset, and every auth call passes the token", () => {
    for (const p of ["app/sign-in/page.tsx", "app/sign-up/page.tsx", "app/sign-in/forgot/page.tsx"]) expect(readFileSync(p, "utf8")).toContain("<Captcha />");
    const actions = readFileSync("app/sign-in/actions.ts", "utf8");
    expect(actions.match(/captchaToken: captchaToken\(form\)/g)).toHaveLength(3);
  });
});
