import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { STOP_EMAILS } from "@/lib/copy";

// Made up tokens only. Nothing is sent and no database is reached.
const TOKEN = "11111111-2222-4333-8444-555555555555";
const state = vi.hoisted(() => ({ known: true, stopped: [] as string[] }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw Object.assign(new Error("redirect"), { to }); } }));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({
    from: () => ({
      select: () => {
        const q = { eq: () => q, maybeSingle: async () => ({ data: state.known ? { user_id: "u1" } : null }) };
        return q;
      },
      delete: () => {
        const q = { eq: (_k: string, t: string) => (state.stopped.push(t), q), select: async () => ({ data: state.known ? [{ user_id: "u1" }] : [], error: null }) };
        return q;
      },
    }),
  }),
}));

const { default: StopPage } = await import("@/app/email/stop/page");
const { stopEmails } = await import("@/app/email/stop/actions");
const { GET, POST } = await import("@/app/email/stop/one-click/route");

const page = async (params: Record<string, string>) => renderToStaticMarkup((await StopPage({ searchParams: Promise.resolve(params) } as never)) as never);
const landing = (p: Promise<unknown>) => p.then(() => "none", (e: { to?: string }) => e.to ?? String(e));
const form = (t: string) => {
  const f = new FormData();
  f.set("t", t);
  return f;
};

beforeEach(() => Object.assign(state, { known: true, stopped: [] }));

describe("the stop page (23 Dec 2026)", () => {
  it("asks before it changes anything: opening the link stops nothing", async () => {
    const html = await page({ t: TOKEN });
    expect(html).toContain(STOP_EMAILS.line);
    expect(html).toContain(`>${STOP_EMAILS.button}<`);
    expect(state.stopped).toEqual([]);
  });

  it("stops the emails when the button is pressed, then says so", async () => {
    expect(await landing(stopEmails(form(TOKEN)))).toBe("/email/stop?done=1");
    expect(state.stopped).toEqual([TOKEN]);
    expect(await page({ done: "1" })).toContain('Done. These emails are off. Turn them back on in <a href="/account#emails">Your account</a>.');
  });

  it("says a used or unknown link no longer works, with no button", async () => {
    state.known = false;
    for (const t of [TOKEN, "nonsense"]) {
      const html = await page({ t });
      expect(html).toContain('That link no longer works. Change this in <a href="/account#emails">Your account</a>.');
      expect(html).not.toContain("<button");
    }
    expect(await landing(stopEmails(form(TOKEN)))).toBe("/email/stop?gone=1");
  });
});

describe("a mail app's one-click stop (23 Dec 2026)", () => {
  it("stops the emails on a post, and answers the same for any token", async () => {
    expect((await POST(new NextRequest(`https://termsrank.test/email/stop/one-click?t=${TOKEN}`, { method: "POST" }))).status).toBe(200);
    expect(state.stopped).toEqual([TOKEN]);
    state.known = false;
    expect((await POST(new NextRequest("https://termsrank.test/email/stop/one-click?t=nonsense", { method: "POST" }))).status).toBe(200);
  });

  it("sends a browser to the stop page instead, which asks first", async () => {
    const res = await GET(new NextRequest(`https://termsrank.test/email/stop/one-click?t=${TOKEN}`));
    expect(res.headers.get("location")).toBe(`https://termsrank.test/email/stop?t=${TOKEN}`);
    expect(state.stopped).toEqual([]);
  });
});
