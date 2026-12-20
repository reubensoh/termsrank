import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/sign-in/actions", () => ({ signIn: vi.fn(), signUp: vi.fn() }));
const { default: Page } = await import("@/app/sign-in/page");
const open = async (problem?: string) =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve(problem ? { problem } : {}) } as never));

describe("the sign-in page", () => {
  it("offers both buttons and the terms line to someone new", async () => {
    const html = await open();
    expect(html).toContain("Create account");
    expect(html).toContain("By creating an account, you accept our");
    expect(html).toContain('type="password"');
  });

  it("asks for nothing after a sign-up but the email link", async () => {
    const html = await open("confirm");
    expect(html).toContain("Check your email for a link to confirm your account.");
    expect(html).not.toContain("<input");
    expect(html).not.toContain("Create account");
    expect(html).not.toContain("<button");
  });

  it("only signs in once the email is confirmed", async () => {
    const html = await open("confirmed");
    expect(html).toContain("Your email is confirmed. Sign in to start.");
    expect(html).toContain('type="password"');
    expect(html).toContain(">Sign in</button>");
    expect(html).not.toContain("Create account");
    expect(html).not.toContain("By creating an account");
    expect(html).toContain("Forgot your password?");
  });

  it("keeps both buttons when a sign-in went wrong", async () => {
    const html = await open("wrong");
    expect(html).toContain("That email and password did not match.");
    expect(html).toContain("Create account");
  });
});
