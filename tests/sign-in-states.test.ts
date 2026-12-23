import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SIGNUP_PAGE } from "@/lib/copy";

vi.mock("@/app/sign-in/actions", () => ({ signIn: vi.fn(), signUp: vi.fn() }));
const { default: SignIn } = await import("@/app/sign-in/page");
const { default: SignUp } = await import("@/app/sign-up/page");
const signIn = async (problem?: string) => renderToStaticMarkup(await SignIn({ searchParams: Promise.resolve(problem ? { problem } : {}) } as never));
const signUp = async (problem?: string) => renderToStaticMarkup(await SignUp({ searchParams: Promise.resolve(problem ? { problem } : {}) } as never));

describe("the sign-in page", () => {
  it("signs in, and sends someone new to a page of its own", async () => {
    const html = await signIn();
    expect(html).toContain(">Sign in</button>");
    expect(html).not.toContain(">Create account</button>");
    expect(html).toContain(`<a href="/sign-up">${SIGNUP_PAGE.toSignUp}</a>`);
    expect(html).not.toContain("By creating an account");
  });

  it("asks for nothing after a sign-up but the email link", async () => {
    const html = await signIn("confirm");
    expect(html).toContain("Check your email for a link to confirm your account.");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<button");
  });

  it("only signs in once the email is confirmed", async () => {
    const html = await signIn("confirmed");
    expect(html).toContain("Your email is confirmed. Sign in to start.");
    expect(html).toContain('type="password"');
    expect(html).not.toContain("/sign-up");
    expect(html).toContain("Forgot your password?");
  });

  it("says when a sign-in went wrong, and still offers a new account", async () => {
    const html = await signIn("wrong");
    expect(html).toContain("That email and password did not match.");
    expect(html).toContain('href="/sign-up"');
  });
});

describe("the create account page", () => {
  it("says what a password needs, asks for it twice, and carries the terms line", async () => {
    const html = await signUp();
    expect(html).toContain("<h1>Create an account</h1>");
    expect(html).toContain(SIGNUP_PAGE.hint);
    expect(html).toContain('name="again"');
    expect(html).toContain(">Create account</button>");
    expect(html).toContain("By creating an account, you accept our");
    expect(html).toContain('href="/sign-in"');
  });

  it("says what went wrong with a sign-up", async () => {
    expect(await signUp("weak")).toContain("Choose a longer password, at least 8 characters.");
    expect(await signUp("match")).toContain("The two passwords do not match.");
  });

  it("is where a refused sign-up goes back to", async () => {
    const { readFileSync } = await import("node:fs");
    const s = readFileSync("app/sign-in/actions.ts", "utf8");
    // Moved 23 Dec 2026: each keeps the site chosen to paste, if any.
    expect(s).toContain('redirect(withNext("/sign-up?problem=weak", next))');
    expect(s).toContain('redirect(withNext("/sign-up?problem=match", next))');
    expect(s).toContain("redirect(withNext(`/sign-up?problem=${signUpProblem(error.code)}`, next))");
  });
});

describe("every account button", () => {
  it("shows it was pressed", async () => {
    const { readFileSync } = await import("node:fs");
    for (const page of ["app/sign-in/page.tsx", "app/sign-up/page.tsx", "app/sign-in/forgot/page.tsx", "app/account/reset/page.tsx", "app/account/page.tsx"])
      expect(readFileSync(page, "utf8"), page).toContain("<PendingButton");
  });
});
