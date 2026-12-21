import { describe, expect, it, vi } from "vitest";

const getUser = vi.fn(async () => ({ data: { user: null } }));
vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn(() => ({ auth: { getUser } })) }));
const { config, proxy } = await import("@/proxy");
const { NextRequest } = await import("next/server");

// The session check runs on every request it matches. Static files should skip it.
const matcher = new RegExp(`^${config.matcher[0]}$`);

describe("proxy matcher", () => {
  it.each(["/icon.svg", "/apple-icon.jpg", "/robots.txt", "/_next/static/chunk.js"])("skips %s", (path) => {
    expect(matcher.test(path)).toBe(false);
  });

  it.each(["/", "/method", "/account", "/d/some-doc"])("runs on %s", (path) => {
    expect(matcher.test(path)).toBe(true);
  });
});

describe("the session refresh (21 Dec 2026)", () => {
  it("skips the sign-in service for someone signed out, and refreshes a session that exists", async () => {
    getUser.mockClear();
    await proxy(new NextRequest("https://site.test/"));
    expect(getUser).not.toHaveBeenCalled();
    const signedIn = new NextRequest("https://site.test/", { headers: { cookie: "sb-abc-auth-token=made-up" } });
    await proxy(signedIn);
    expect(getUser).toHaveBeenCalledTimes(1);
  });
});
