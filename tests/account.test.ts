import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT, SIGNUP_CLOSED } from "@/lib/copy";

class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}

const state = vi.hoisted(() => ({
  user: null as null | { id: string },
  viewer: null as null | { id: string; email: string; isAdmin: boolean },
  updateError: null as null | { message: string },
  updates: [] as { password?: string }[],
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  visitorClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
      updateUser: async (attrs: { password?: string }) => {
        state.updates.push(attrs);
        return { error: state.updateError };
      },
    },
  }),
  getViewer: async () => state.viewer,
}));

const { changePassword } = await import("@/app/account/actions");
const { default: AccountPage } = await import("@/app/account/page");

function form(password: string, again: string) {
  const f = new FormData();
  f.set("password", password);
  f.set("again", again);
  return f;
}

async function landing(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof Redirect) return e.to;
    throw e;
  }
  throw new Error("expected a redirect");
}

beforeEach(() => {
  state.user = { id: "u1" };
  state.viewer = { id: "u1", email: "tester@example.com", isAdmin: false };
  state.updateError = null;
  state.updates = [];
});

describe("changePassword", () => {
  it("sends someone signed out to sign in and changes nothing", async () => {
    state.user = null;
    expect(await landing(changePassword(form("a-long-password", "a-long-password")))).toBe("/sign-in");
    expect(state.updates).toEqual([]);
  });

  it("refuses a password under 8 characters", async () => {
    expect(await landing(changePassword(form("short7!", "short7!")))).toBe("/account?problem=short");
    expect(state.updates).toEqual([]);
  });

  it("refuses two entries that do not match", async () => {
    expect(await landing(changePassword(form("a-long-password", "a-long-passw0rd")))).toBe("/account?problem=match");
    expect(state.updates).toEqual([]);
  });

  it("changes a valid password once and says so", async () => {
    expect(await landing(changePassword(form("a-long-password", "a-long-password")))).toBe("/account?done=1");
    expect(state.updates).toEqual([{ password: "a-long-password" }]);
  });

  it("accepts exactly 8 characters", async () => {
    expect(await landing(changePassword(form("12345678", "12345678")))).toBe("/account?done=1");
  });

  it("shows the failure line when Supabase refuses", async () => {
    state.updateError = { message: "refused" };
    expect(await landing(changePassword(form("a-long-password", "a-long-password")))).toBe("/account?problem=failed");
  });
});

describe("the account page", () => {
  it("sends someone signed out to sign in", async () => {
    state.viewer = null;
    const page = AccountPage({ searchParams: Promise.resolve({}) } as never);
    expect(await landing(page)).toBe("/sign-in");
  });
});

// The PO signed these lines on condition of a word count: at most 10 words a sentence, no dashes.
describe("signed account lines", () => {
  const lines = { SIGNUP_CLOSED, ...ACCOUNT };
  const words = (s: string) => s.split(/(?<=[.?!])\s+/).map((x) => x.split(/\s+/).filter(Boolean).length);

  it.each(Object.entries(lines))("%s keeps every sentence to 10 words", (_k, v) => {
    expect(Math.max(...words(v))).toBeLessThanOrEqual(10);
  });

  it.each(Object.entries(lines))("%s has no dashes", (_k, v) => {
    expect(v).not.toMatch(/[‒-―]|\s-\s/);
  });

  it("keeps the signed words exactly", () => {
    expect(SIGNUP_CLOSED).toBe("New accounts are by invitation.");
    expect(ACCOUNT).toEqual({
      title: "Your account",
      heading: "Change your password",
      newPassword: "New password",
      again: "Type it again",
      save: "Save password",
      done: "Your password is changed.",
      short: "Use at least 8 characters.",
      match: "The two passwords do not match.",
      failed: "We could not change it. Try again.",
    });
  });
});
