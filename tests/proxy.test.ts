import { describe, expect, it, vi } from "vitest";

vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));
const { config } = await import("@/proxy");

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
