import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as copy from "@/lib/copy";
import { safeNext, signUpProblem, withNext } from "@/lib/signup";

const read = (f: string) => readFileSync(f, "utf8");
const longest = (line: string) => Math.max(...line.split(/(?<=[.?!])\s+/).map((s) => s.split(/\s+/).length));

describe("signing up", () => {
  it("sends the confirming link back to our own site", () => {
    // Moved 23 Dec 2026: with the site chosen to paste, if any.
    expect(read("app/sign-in/actions.ts")).toContain("emailRedirectTo: withNext(`${siteUrl()}/auth/callback`, next)");
  });

  it("brings someone back only to our own document pages, or the reset page (23 Dec 2026)", () => {
    expect(safeNext("/d/shop.test-terms-ab12")).toBe("/d/shop.test-terms-ab12");
    expect(safeNext("/account/reset")).toBe("/account/reset");
    for (const bad of ["https://evil.test/d/x", "//evil.test/d/x", "/d/x?y=1", "/d/x#y", "/d/../admin", "/admin", "/d/", "/d/a/b", null, ""])
      expect(safeNext(bad as string | null), String(bad)).toBeNull();
    expect(withNext("/sign-up", "/d/shop-terms")).toBe("/sign-up?next=%2Fd%2Fshop-terms");
    expect(withNext("/sign-in?problem=wrong", "/d/shop-terms")).toBe("/sign-in?problem=wrong&next=%2Fd%2Fshop-terms");
    expect(withNext("/sign-up", "https://evil.test")).toBe("/sign-up");
  });

  it("says why Supabase turned a sign-up down, never whether the email has an account", () => {
    expect(signUpProblem("signup_disabled")).toBe("signup");
    expect(signUpProblem("weak_password")).toBe("weak");
    expect(signUpProblem("over_email_send_rate_limit")).toBe("many");
    expect(signUpProblem("user_already_exists")).toBe("failed");
    expect(signUpProblem(undefined)).toBe("failed");
  });

  it("asks people to accept the terms and privacy notice, with links to both", () => {
    const page = read("app/sign-up/page.tsx");
    expect(page).toContain('<Link href="/terms">{SIGNUP.consent[1]}</Link>');
    expect(page).toContain('<Link href="/privacy">{SIGNUP.consent[3]}</Link>');
    expect(read("app/sign-in/page.tsx")).toContain('<Link href="/sign-in/forgot">{SIGNUP.forgot}</Link>');
  });
});

describe("resetting a password", () => {
  it("only lands on our own reset page, never anywhere a link names", () => {
    expect(safeNext("/account/reset")).toBe("/account/reset");
    for (const next of ["https://evil.test", "//evil.test", "/admin", null]) expect(safeNext(next)).toBeNull();
  });

  it("answers the same whether or not the email has an account", () => {
    const s = read("app/sign-in/actions.ts");
    expect(s).toContain('redirect("/sign-in/forgot?sent=1")');
    expect(s).not.toMatch(/resetPasswordForEmail[^;]*;\s*if \(error\)/);
  });

  it("sets a new password without the old one only for the account the link was for, within minutes", () => {
    const route = read("app/auth/callback/route.ts");
    expect(route).toContain("response.cookies.set(RESET_COOKIE, data.user.id, { httpOnly: true, secure: true, sameSite: \"lax\", path: \"/account\", maxAge: RESET_MINUTES * 60 })");
    for (const f of ["app/account/reset/actions.ts", "app/account/reset/page.tsx"]) expect(read(f)).toMatch(/get\(RESET_COOKIE\)\?\.value !== (data\.user|viewer)\.id/);
    expect(read("app/account/reset/actions.ts")).toContain('jar.delete({ name: RESET_COOKIE, path: "/account" })');
  });
});

describe("limits", () => {
  const sql = read("supabase/migrations/20261219150000_signups.sql");
  it("count a reading the AI answered, even if it then failed, and cap the whole site each day", () => {
    expect(sql).toContain("(status <> 'failed' or ai_used)");
    expect(sql).toContain("raise exception 'site full today'");
    expect(sql).toContain("not exists (select 1 from public.admins a where a.user_id = d.created_by)");
  });
  it("keep each person's free readings away from the public", () => {
    expect(sql).toContain("alter table public.allowances enable row level security;");
    expect(sql).not.toMatch(/create policy[^;]*allowances/);
    expect(sql).toContain("grant execute on function public.set_allowance(text, int) to service_role;");
  });
  it("send the whole site's limit to the database and say when it is reached", () => {
    const actions = read("app/actions.ts");
    expect(actions).toContain("p_site_limit: SITE_DAILY,");
    expect(actions).toContain('error.message.includes("site full") ? "/?problem=full"');
  });
});

describe("the new words", () => {
  it("keep to ten words a sentence, with no dashes", () => {
    const lines = [...Object.values(copy.SIGNUP).flat(), ...Object.values(copy.RESET), copy.SITE_FULL, copy.FREE_USED];
    for (const line of lines) {
      expect(longest(line), line).toBeLessThanOrEqual(10);
      expect(line).not.toMatch(/[‒-―]|\s-\s/);
    }
  });
});

describe("the privacy notice and terms, for open sign-up", () => {
  it("describe accounts anyone makes, and drop the tester-only lines", async () => {
    const { LEGAL_FACTS, privacyNotice, termsOfUse } = await import("@/lib/legal");
    const privacy = privacyNotice(LEGAL_FACTS).flatMap((s) => [s.heading, ...s.lines]);
    const terms = termsOfUse(LEGAL_FACTS).flatMap((s) => [s.heading, ...s.lines]);
    expect(privacy).toContain("If you make an account");
    // Pins moved 26 Dec 2026: our own documents under our own eight points (PENDING the PO's signature).
    expect(privacy).toContain("We email you to confirm your address.");
    expect(privacy).toContain("You can delete your account yourself in Your account.");
    expect(privacy).toContain("Resend sends our account emails from Japan.");
    expect(privacy).toContain("It stores them in the United States.");
    expect(privacy).toContain("Vercel, Anthropic and Resend are in the United States.");
    expect(terms).toContain("Accounts, leaving and closing");
    expect([...privacy, ...terms].join(" ")).not.toMatch(/test ends|Testers|Our team makes your account/);
  });
});
