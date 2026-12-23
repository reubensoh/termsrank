import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WELCOME_EMAIL } from "@/lib/copy";

// The PO pastes this file into Supabase (Authentication, Email Templates, Confirm signup). It lives here so its
// words are reviewed like the rest of the site.
const html = readFileSync("supabase/templates/confirm-signup.html", "utf8");

describe("the welcome email (22 Dec 2026)", () => {
  it("says every signed line, word for word", () => {
    const lines = [WELCOME_EMAIL.preview, WELCOME_EMAIL.heading, ...WELCOME_EMAIL.body, WELCOME_EMAIL.button, WELCOME_EMAIL.closing, WELCOME_EMAIL.notYou];
    for (const line of lines) expect(html).toContain(`>${line}<`);
    expect(html).toContain(`<title>${WELCOME_EMAIL.subject}</title>`);
  });

  it("has one link, the confirm link Supabase fills in, and nothing to track", () => {
    expect([...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual(["{{ .ConfirmationURL }}"]);
    expect(html).not.toMatch(/<img|https?:\/\/|src=/i);
  });

  it("names no company, and stays an account email", () => {
    expect(html).not.toMatch(/gambling|adult|casino|betting|follow us|share/i);
  });

  it("leads with warmth, and lets someone who did not sign up ignore it (23 Dec 2026)", () => {
    const at = (line: string) => html.indexOf(`>${line}<`);
    expect(at(WELCOME_EMAIL.heading)).toBeLessThan(at(WELCOME_EMAIL.closing));
    expect(at(WELCOME_EMAIL.closing)).toBeLessThan(at(WELCOME_EMAIL.body[0]));
    expect(at(WELCOME_EMAIL.body[1])).toBeLessThan(at(WELCOME_EMAIL.button));
    expect(at(WELCOME_EMAIL.button)).toBeLessThan(at(WELCOME_EMAIL.notYou));
  });
});
