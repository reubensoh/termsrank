import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ACCOUNT, ACCOUNT_CHECK, ACCOUNT_PAGE, SIGNUP_CLOSED } from "@/lib/copy";
import { addedState } from "@/lib/account";

class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}

const state = vi.hoisted(() => ({
  user: null as null | { id: string; email?: string },
  currentOk: true,
  signIns: [] as { email: string; password: string }[],
  viewer: null as null | { id: string; email: string; isAdmin: boolean },
  updateError: null as null | { message: string },
  updates: [] as { password?: string }[],
  docs: [] as Record<string, unknown>[],
  allowance: null as null | number,
  deleted: [] as string[],
  deleteError: null as null | { message: string },
  signOuts: 0,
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
      signInWithPassword: async (c: { email: string; password: string }) => {
        state.signIns.push(c);
        return { error: state.currentOk ? null : { message: "Invalid login credentials" } };
      },
      updateUser: async (attrs: { password?: string }) => {
        state.updates.push(attrs);
        return { error: state.updateError };
      },
      signOut: async () => {
        state.signOuts++;
        return { error: null };
      },
    },
  }),
  getViewer: async () => state.viewer,
  serverClient: () => ({
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          state.deleted.push(id);
          return { error: state.deleteError };
        },
      },
    },
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        or: () => q,
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: table === "allowances" && state.allowance !== null ? { free_readings: state.allowance } : null }),
        then: (ok: (v: unknown) => void) =>
          ok(table === "documents" ? { data: state.docs, count: state.docs.length, error: null } : { data: null, count: 0, error: null }),
      };
      return q;
    },
  }),
}));

const { changePassword, deleteAccount } = await import("@/app/account/actions");
const { default: AccountPage } = await import("@/app/account/page");

function form(password: string, again: string, current = "the-old-password") {
  const f = new FormData();
  f.set("current", current);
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
  state.user = { id: "u1", email: "tester@example.com" };
  state.currentOk = true;
  state.signIns = [];
  state.viewer = { id: "u1", email: "tester@example.com", isAdmin: false };
  state.updateError = null;
  state.updates = [];
  state.docs = [];
  state.allowance = null;
  state.deleted = [];
  state.deleteError = null;
  state.signOuts = 0;
});

describe("changePassword", () => {
  it("sends someone signed out to sign in and changes nothing", async () => {
    state.user = null;
    expect(await landing(changePassword(form("a-long-password", "a-long-password")))).toBe("/sign-in");
    expect(state.updates).toEqual([]);
  });

  it("refuses a password under 8 characters", async () => {
    expect(await landing(changePassword(form("short7!", "short7!")))).toBe("/account?problem=short#sign-in");
    expect(state.updates).toEqual([]);
  });

  it("refuses two entries that do not match", async () => {
    expect(await landing(changePassword(form("a-long-password", "a-long-passw0rd")))).toBe("/account?problem=match#sign-in");
    expect(state.updates).toEqual([]);
  });

  it("refuses a wrong current password and changes nothing", async () => {
    state.currentOk = false;
    expect(await landing(changePassword(form("a-long-password", "a-long-password", "a-guess")))).toBe("/account?problem=current#sign-in");
    expect(state.signIns).toEqual([{ email: "tester@example.com", password: "a-guess" }]);
    expect(state.updates).toEqual([]);
  });

  it("checks the current password against the signed-in person's own email", async () => {
    await landing(changePassword(form("a-long-password", "a-long-password")));
    expect(state.signIns).toEqual([{ email: "tester@example.com", password: "the-old-password" }]);
  });

  it("does not check the current password when the new one is refused first", async () => {
    await landing(changePassword(form("short", "short")));
    expect(state.signIns).toEqual([]);
  });

  it("changes a valid password once and says so", async () => {
    expect(await landing(changePassword(form("a-long-password", "a-long-password")))).toBe("/account?done=1#sign-in");
    expect(state.updates).toEqual([{ password: "a-long-password" }]);
  });

  it("accepts exactly 8 characters", async () => {
    expect(await landing(changePassword(form("12345678", "12345678")))).toBe("/account?done=1#sign-in");
  });

  it("shows the failure line when Supabase refuses", async () => {
    state.updateError = { message: "refused" };
    expect(await landing(changePassword(form("a-long-password", "a-long-password")))).toBe("/account?problem=failed#sign-in");
  });
});

describe("the account page", () => {
  it("sends someone signed out to sign in", async () => {
    state.viewer = null;
    const page = AccountPage({ searchParams: Promise.resolve({}) } as never);
    expect(await landing(page)).toBe("/sign-in");
  });

  it("shows only known lines, and survives a crafted one", async () => {
    for (const problem of ["__proto__", "constructor", "toString", "nope"]) {
      const el = await AccountPage({ searchParams: Promise.resolve({ problem }) } as never);
      const html = renderToStaticMarkup(el as never);
      expect(html).not.toContain('role="alert"');
    }
    const el = await AccountPage({ searchParams: Promise.resolve({ problem: "current" }) } as never);
    expect(renderToStaticMarkup(el as never)).toContain(ACCOUNT_CHECK.wrong);
  });

  it("asks for the current password and offers the account's email to password managers", async () => {
    // HTML attribute names ignore case; the static renderer writes "autoComplete".
    const html = renderToStaticMarkup((await AccountPage({ searchParams: Promise.resolve({}) } as never)) as never).toLowerCase();
    expect(html).toContain('autocomplete="current-password"');
    expect(html).toContain('autocomplete="username"');
    expect(html).toContain('value="tester@example.com"');
  });
});

const page = async (params: Record<string, string> = {}) => renderToStaticMarkup((await AccountPage({ searchParams: Promise.resolve(params) } as never)) as never);
const doc = (over: Record<string, unknown>) => ({ id: "d1", slug: "shop-terms", company: "Shop", doc_type: "terms", status: "done", awaiting_check: false, same_as: null, reading_started_at: null, ...over });

describe("the account page in four parts (22 Dec 2026)", () => {
  it("shows readings left, what you added, sign in, then your data, in that order", async () => {
    state.docs = [doc({})];
    const html = await page();
    const at = ["readings", "added", "sign-in", "data"].map((id) => html.indexOf(`id="${id}"`));
    expect(at.every((n, i) => n > -1 && (i === 0 || n > at[i - 1]))).toBe(true);
    expect(html).toContain(ACCOUNT_PAGE.left(2, 3));
    expect(html).toContain(`${ACCOUNT_PAGE.email}: <b>tester@example.com</b>`);
  });

  it("counts readings left against the person's own allowance, and says admins have none", async () => {
    state.allowance = 10;
    state.docs = [doc({}), doc({ id: "d2", status: "failed" })];
    expect(await page()).toContain(ACCOUNT_PAGE.left(8, 10));
    state.viewer = { id: "u1", email: "tester@example.com", isAdmin: true };
    const admin = await page();
    expect(admin).toContain(ACCOUNT_PAGE.noLimit);
    expect(admin).toContain(ACCOUNT_PAGE.admin);
    expect(admin).not.toContain(ACCOUNT_PAGE.deleteButton);
  });

  it("says where each added document stands, and links only those worth opening", () => {
    const s = ACCOUNT_PAGE.states;
    expect(addedState(doc({}))).toEqual({ words: s.read, link: true, paste: false });
    expect(addedState(doc({ awaiting_check: true }))).toEqual({ words: s.waiting, link: false, paste: false });
    expect(addedState(doc({ status: "queued" }))).toEqual({ words: s.reading, link: false, paste: false });
    expect(addedState(doc({ status: "failed" }))).toEqual({ words: s.failed, link: false, paste: true });
    expect(addedState(doc({ status: "failed", same_as: "d0" }))).toEqual({ words: s.repeat, link: true, paste: false });
  });

  it("lists what you added with a paste link for one we could not read, and says when there is none", async () => {
    expect(await page()).toContain(ACCOUNT_PAGE.none);
    state.docs = [doc({}), doc({ id: "d2", slug: "shop-privacy", company: "Shop", doc_type: "privacy", status: "failed" })];
    const html = await page();
    expect(html).toContain('<a href="/d/shop-terms">Shop</a>');
    expect(html).toContain(`${ACCOUNT_PAGE.states.failed} · <a href="/d/shop-privacy">${ACCOUNT_PAGE.paste}</a>`);
    expect(html).not.toContain(ACCOUNT_PAGE.all(2));
  });

  it("shows a delete problem beside Your data, not the password", async () => {
    const html = await page({ problem: "delete-current" });
    expect(html.indexOf(ACCOUNT_CHECK.wrong)).toBeGreaterThan(html.indexOf('id="data"'));
  });
});

describe("deleting your own account (22 Dec 2026)", () => {
  const del = (current = "the-old-password") => {
    const f = new FormData();
    f.set("current", current);
    return deleteAccount(f);
  };

  it("needs the current password, deletes the account, signs out and says so", async () => {
    expect(await landing(del())).toBe("/sign-in?problem=deleted");
    expect(state.signIns).toEqual([{ email: "tester@example.com", password: "the-old-password" }]);
    expect(state.deleted).toEqual(["u1"]);
    expect(state.signOuts).toBe(1);
  });

  it("deletes nothing on a wrong password, for an admin, or when signed out", async () => {
    state.currentOk = false;
    expect(await landing(del("a-guess"))).toBe("/account?problem=delete-current#data");
    state.currentOk = true;
    state.viewer = { id: "u1", email: "tester@example.com", isAdmin: true };
    expect(await landing(del())).toBe("/account?problem=admin#data");
    state.viewer = null;
    expect(await landing(del())).toBe("/sign-in");
    expect(state.deleted).toEqual([]);
  });

  it("says so when the delete fails, and stays signed in", async () => {
    state.deleteError = { message: "no" };
    expect(await landing(del())).toBe("/account?problem=delete-failed#data");
    expect(state.signOuts).toBe(0);
  });
});

// The PO signed these lines on condition of a word count: at most 10 words a sentence, no dashes.
describe("signed account lines", () => {
  const lines = { SIGNUP_CLOSED, ...ACCOUNT, ...ACCOUNT_CHECK };
  const words = (s: string) => s.split(/(?<=[.?!])\s+/).map((x) => x.split(/\s+/).filter(Boolean).length);

  it.each(Object.entries(lines))("%s keeps every sentence to 10 words", (_k, v) => {
    expect(Math.max(...words(v))).toBeLessThanOrEqual(10);
  });

  it.each(Object.entries(lines))("%s has no dashes", (_k, v) => {
    expect(v).not.toMatch(/[‒-―]|\s-\s/);
  });

  it("keeps the signed words exactly", () => {
    expect(SIGNUP_CLOSED).toBe("New accounts are by invitation.");
    expect(ACCOUNT_CHECK).toEqual({ current: "Current password", wrong: "Your current password did not match." });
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
