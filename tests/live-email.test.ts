import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIVE_EMAIL } from "@/lib/copy";

// Made up people and documents on .test hosts. Nothing is sent: the sender is faked.
const sent = vi.hoisted(() => ({ emails: [] as { to: string; subject: string; html: string; text: string; headers?: Record<string, string> }[], ok: true }));
vi.mock("@/lib/send-email", async (real) => ({
  ...(await real<typeof import("@/lib/send-email")>()),
  sendEmail: async (e: (typeof sent.emails)[number]) => (sent.emails.push(e), sent.ok),
}));

const { liveEmail, noticeIfLive, isLive } = await import("@/lib/live-email");
const { sendEmail: realSend } = await vi.importActual<typeof import("@/lib/send-email")>("@/lib/send-email");
const { isToken, stopByToken } = await import("@/lib/stop-emails");

const SITE = "https://termsrank.test";
const TOKEN = "11111111-2222-4333-8444-555555555555";
const doc = (more: Record<string, unknown> = {}) => ({
  id: "d1", slug: "sample.test-terms-ab12", company: "Sample", doc_type: "terms", industry: "Games",
  status: "done", awaiting_check: false, created_by: "u1", live_emailed_at: null as string | null, ...more,
});

// A fake database: the document, whether its adder asked, their email, and every update made.
type Db = { doc: ReturnType<typeof doc> | null; asked: boolean; email: string | null; updates: { value: Record<string, unknown>; where: unknown[][] }[]; deleted: string[] };
const fake = (db: Db) => ({
  from: (table: string) => ({
    select: () => {
      const q = { eq: () => q, maybeSingle: async () => ({ data: table === "documents" ? db.doc : db.asked ? { stop_token: TOKEN, user_id: "u1" } : null }) };
      return q;
    },
    update: (value: Record<string, unknown>) => {
      const entry = { value, where: [] as unknown[][] };
      db.updates.push(entry);
      const claimable = () => db.doc && (value.live_emailed_at === null || db.doc.live_emailed_at === null);
      const q = {
        eq: (k: string, v: unknown) => (entry.where.push([k, v]), q),
        is: (k: string, v: unknown) => (entry.where.push([k, v]), q),
        select: async () => {
          const ok = claimable();
          if (ok && db.doc) db.doc.live_emailed_at = value.live_emailed_at as string | null;
          return { data: ok ? [{ id: "d1" }] : [] };
        },
        then: (done: (v: unknown) => void) => {
          if (db.doc) db.doc.live_emailed_at = value.live_emailed_at as string | null;
          done({ error: null });
        },
      };
      return q;
    },
    delete: () => {
      const q = {
        eq: (_k: string, v: string) => (db.deleted.push(v), q),
        select: async () => ({ data: db.asked ? [{ user_id: "u1" }] : [], error: null }),
      };
      return q;
    },
  }),
  auth: { admin: { getUserById: async () => ({ data: { user: db.email ? { email: db.email } : null } }) } },
});
let db: Db;
beforeEach(() => {
  sent.emails = [];
  sent.ok = true;
  db = { doc: doc(), asked: true, email: "tester@example.test", updates: [], deleted: [] };
});

describe("the email when a reading goes live (23 Dec 2026)", () => {
  it("thanks the adder by name and links to the reading", () => {
    const e = liveEmail(doc(), "tester@example.test", TOKEN, SITE);
    expect(e.subject).toBe(LIVE_EMAIL.subject);
    expect(e.html).toContain(LIVE_EMAIL.named("Sample", "terms of service"));
    expect(e.html).toContain(`href="${SITE}/d/sample.test-terms-ab12"`);
    expect(e.html).toContain(`>${LIVE_EMAIL.seeReading}<`);
    expect(e.text).toContain(`${SITE}/d/sample.test-terms-ab12`);
  });

  it("never names a Gambling or Adult company or document, even in its link", () => {
    for (const industry of ["Gambling", "Adult", " adult "]) {
      const e = liveEmail(doc({ industry, company: "Casinoname", slug: "casinoname.test-terms-cd34" }), "tester@example.test", TOKEN, SITE);
      const all = `${e.subject} ${e.html} ${e.text}`;
      expect(all).not.toMatch(/casinoname|terms of service/i);
      expect(e.html).toContain(LIVE_EMAIL.unnamed);
      expect(e.html).toContain(`href="${SITE}/account#added"`);
      expect(e.html).toContain(`>${LIVE_EMAIL.seeAdded}<`);
    }
  });

  it("names a privacy policy as one", () => {
    expect(liveEmail(doc({ doc_type: "privacy" }), "t@example.test", TOKEN, SITE).html).toContain(LIVE_EMAIL.named("Sample", "privacy policy"));
  });

  it("escapes a company name, so it cannot add markup or links", () => {
    const e = liveEmail(doc({ company: 'Sam<a href="x">ple' }), "t@example.test", TOKEN, SITE);
    expect(e.html).not.toContain('<a href="x">');
    expect(e.html).toContain("Sam&lt;a href=&quot;x&quot;&gt;ple");
  });

  it("carries a stop link, mail apps' one-click stop, and no tracking", () => {
    const e = liveEmail(doc(), "t@example.test", TOKEN, SITE);
    expect(e.html).toContain(`href="${SITE}/email/stop?t=${TOKEN}"`);
    expect(e.html).toContain(`>${LIVE_EMAIL.stop}<`);
    expect(e.headers).toEqual({ "List-Unsubscribe": `<${SITE}/email/stop/one-click?t=${TOKEN}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    expect([...e.html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual([`${SITE}/d/sample.test-terms-ab12`, `${SITE}/email/stop?t=${TOKEN}`]);
    expect(e.html).not.toMatch(/<img|src=/i);
  });

  it("counts as live only when read, not waiting and not held", () => {
    expect(isLive(doc())).toBe(true);
    expect(isLive(doc({ awaiting_check: true }))).toBe(false);
    expect(isLive(doc({ industry: "Held" }))).toBe(false);
    expect(isLive(doc({ status: "failed" }))).toBe(false);
  });
});

describe("who gets it, and how often (23 Dec 2026)", () => {
  const run = () => noticeIfLive(fake(db) as never, "d1");

  it("sends one email to an adder who asked, and marks the document", async () => {
    await run();
    expect(sent.emails.map((e) => e.to)).toEqual(["tester@example.test"]);
    expect(db.doc!.live_emailed_at).not.toBeNull();
    await run();
    expect(sent.emails).toHaveLength(1);
  });

  it("sends nothing to someone who did not ask", async () => {
    db.asked = false;
    await run();
    expect(sent.emails).toEqual([]);
  });

  it("sends nothing while the reading is waiting or held", async () => {
    db.doc = doc({ awaiting_check: true });
    await run();
    db.doc = doc({ industry: "Held" });
    await run();
    expect(sent.emails).toEqual([]);
  });

  it("sends nothing for a document no person added", async () => {
    db.doc = doc({ created_by: null });
    await run();
    expect(sent.emails).toEqual([]);
  });

  it("lets a later release try again when sending fails", async () => {
    sent.ok = false;
    await run();
    expect(sent.emails).toHaveLength(1);
    expect(db.doc!.live_emailed_at).toBeNull();
  });
});

describe("sending through Resend", () => {
  const email = { to: "t@example.test", subject: "S", html: "<p>H</p>", text: "H" };

  it("sends nothing without a key", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    expect(await realSend(email, {})).toBe(false);
    expect(f).not.toHaveBeenCalled();
    f.mockRestore();
  });

  it("sends from our address, asking for no tracking", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await realSend(email, { RESEND_API_KEY: "made-up-key" })).toBe(true);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const body = JSON.parse(String(init.body));
    expect(body.from).toBe("TermsRank <support@termsrank.com>");
    expect(body.to).toEqual(["t@example.test"]);
    expect(JSON.stringify(body)).not.toMatch(/track/i);
    f.mockRestore();
  });

  it("returns false, never throws, when Resend refuses", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 429 }));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await realSend(email, { RESEND_API_KEY: "made-up-key" })).toBe(false);
    f.mockRestore();
    quiet.mockRestore();
  });
});

describe("the stop link (23 Dec 2026)", () => {
  it("takes only a token, never anything else, to the database", async () => {
    expect(isToken(TOKEN)).toBe(true);
    for (const t of ["", "x", "1 or 1=1", null, `${TOKEN}x`]) {
      expect(isToken(t)).toBe(false);
      expect(await stopByToken(fake(db) as never, t)).toBe(false);
    }
    expect(db.deleted).toEqual([]);
  });

  it("turns the emails off for the token's owner", async () => {
    expect(await stopByToken(fake(db) as never, TOKEN)).toBe(true);
    expect(db.deleted).toEqual([TOKEN]);
  });
});
