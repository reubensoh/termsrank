import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Someone who chose a site to paste comes back to it once signed in (23 Dec 2026). Made up values only.
const state = vi.hoisted(() => ({ exchange: { data: { user: { id: "u1" } }, error: null } as unknown, signIn: { error: null } as unknown, signUp: {} as unknown, asked: [] as unknown[] }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw Object.assign(new Error("redirect"), { to }); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("@/lib/site-url", () => ({ siteUrl: () => "https://site.test" }));
vi.mock("@/lib/supabase/server", () => ({
  visitorClient: async () => ({
    auth: {
      exchangeCodeForSession: async () => state.exchange,
      signInWithPassword: async () => state.signIn,
      signUp: async (args: unknown) => (state.asked.push(args), state.signUp),
    },
  }),
}));
const { GET } = await import("@/app/auth/callback/route");
const { signIn, signUp } = await import("@/app/sign-in/actions");
const { default: SignUpPage } = await import("@/app/sign-up/page");

const landing = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as { to?: string }).to;
  }
};
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const callback = async (query: string) => (await GET(new (await import("next/server")).NextRequest(`https://site.test/auth/callback?${query}`))).headers.get("location");

beforeEach(() => Object.assign(state, { exchange: { data: { user: { id: "u1" } }, error: null }, signIn: { error: null }, signUp: { data: { session: null }, error: null }, asked: [] }));

describe("coming back to the chosen site (23 Dec 2026)", () => {
  it("asks Supabase to send the confirm link back with the site, and only a site of ours", async () => {
    await landing(signUp(form({ email: "a@example.test", password: "long enough pass", next: "/d/shop-terms" })));
    expect(state.asked[0]).toMatchObject({ options: { emailRedirectTo: "https://site.test/auth/callback?next=%2Fd%2Fshop-terms" } });
    await landing(signUp(form({ email: "a@example.test", password: "long enough pass", next: "https://evil.test" })));
    expect(state.asked[1]).toMatchObject({ options: { emailRedirectTo: "https://site.test/auth/callback" } });
  });

  it("lands on the site once the email is confirmed, or on sign in with it when opened elsewhere", async () => {
    expect(await callback("code=c1&next=%2Fd%2Fshop-terms")).toBe("https://site.test/d/shop-terms");
    expect(await callback("code=c1")).toBe("https://site.test/");
    expect(await callback("code=c1&next=%2F%2Fevil.test")).toBe("https://site.test/");
    state.exchange = { data: { user: null }, error: { message: "other browser" } };
    expect(await callback("code=c1&next=%2Fd%2Fshop-terms")).toBe("https://site.test/sign-in?problem=confirmed&next=%2Fd%2Fshop-terms");
  });

  it("signs in straight to the site, and keeps it through a wrong password", async () => {
    expect(await landing(signIn(form({ email: "a@example.test", password: "x", next: "/d/shop-terms" })))).toBe("/d/shop-terms");
    expect(await landing(signIn(form({ email: "a@example.test", password: "x" })))).toBe("/");
    state.signIn = { error: { message: "no" } };
    expect(await landing(signIn(form({ email: "a@example.test", password: "x", next: "/d/shop-terms" })))).toBe("/sign-in?problem=wrong&next=%2Fd%2Fshop-terms");
  });

  it("carries the site in the sign up form and its link to sign in", async () => {
    const html = renderToStaticMarkup(createElement("div", null, await SignUpPage({ searchParams: Promise.resolve({ next: "/d/shop-terms" }) } as never)));
    expect(html).toContain('<input type="hidden" name="next" value="/d/shop-terms"/>');
    expect(html).toContain('href="/sign-in?next=%2Fd%2Fshop-terms"');
    const plain = renderToStaticMarkup(createElement("div", null, await SignUpPage({ searchParams: Promise.resolve({ next: "https://evil.test" }) } as never)));
    expect(plain).not.toContain('name="next"');
  });
});
