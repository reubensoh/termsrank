import { beforeEach, describe, expect, it, vi } from "vitest";
import { MORE_READINGS } from "@/lib/copy";

// Made up accounts only. Nothing is sent: the mailer is faked.
const sent = vi.hoisted(() => ({ emails: [] as { to: string; subject: string; html: string; text: string; headers?: unknown }[] }));
vi.mock("@/lib/send-email", () => ({
  sendEmail: async (e: (typeof sent.emails)[number]) => {
    sent.emails.push(e);
    return true;
  },
}));
vi.mock("@/lib/allowance", () => ({ freeReadingsLeft: async () => 7 }));

const { moreReadingsEmail, noticeMoreReadings } = await import("@/lib/more-readings-email");

const fakeDb = (added: boolean) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: added ? [{ id: "d1" }] : [] }) }) }) }) }) as never;
const account = { id: "u1", email: "member@example.test" };

beforeEach(() => (sent.emails = []));

// Signed by the PO, 27 Dec 2026 (the voice sweep).
describe("the more readings email", () => {
  it("says the new number, what is left, and how readings work, in the signed words", () => {
    const e = moreReadingsEmail("member@example.test", 10, 7, true, "https://site.test");
    expect(e.subject).toBe("You have more readings on TermsRank");
    for (const line of ["We've given you more free readings.", "Thank you for the links you've added so far.", "You now have 10 free readings.", "7 of them are left to use.", "If it can't start at all, we give it back.", "Terms get clearer when more of us read them.", "You get this because we raised your free readings."])
      expect(e.text).toContain(line);
    expect(e.html).toContain("You now have 10 free readings. Here&#x27;s how they work.".replace("&#x27;", "'"));
    expect(e.html).toContain('href="https://site.test/account#added"');
  });

  it("thanks them for links only when they have added one", () => {
    expect(moreReadingsEmail("m@example.test", 10, 10, false).text).not.toContain(MORE_READINGS.thanks);
  });

  it("is a service email: one link, to their own account, and no stop link or offer", () => {
    const e = moreReadingsEmail("m@example.test", 10, 7, true, "https://site.test");
    expect(e.html.match(/href="/g)).toHaveLength(1);
    expect(e.headers).toBeUndefined();
    expect(e.text).not.toMatch(/\b(buy|offer|upgrade|share|unsubscribe|stop)\b/i);
  });

  it("keeps every line to ten words, with no dashes", () => {
    const lines = [MORE_READINGS.subject, MORE_READINGS.preview(10), MORE_READINGS.heading, MORE_READINGS.given, MORE_READINGS.thanks, MORE_READINGS.now(10), MORE_READINGS.left(7), ...MORE_READINGS.rules.flat(), ...MORE_READINGS.closing, MORE_READINGS.why, MORE_READINGS.notYou];
    for (const l of lines) {
      expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(10);
      expect(l).not.toMatch(/[—–]/);
    }
  });
});

describe("when it is sent", () => {
  it("goes when an admin raises their free readings", async () => {
    expect(await noticeMoreReadings(fakeDb(true), account, 3, 10)).toBe(true);
    expect(sent.emails).toHaveLength(1);
    expect(sent.emails[0].to).toBe("member@example.test");
    expect(sent.emails[0].text).toContain("7 of them are left to use.");
  });

  it("never goes when their readings stay the same or go down", async () => {
    expect(await noticeMoreReadings(fakeDb(true), account, 10, 10)).toBe(false);
    expect(await noticeMoreReadings(fakeDb(true), account, 10, 5)).toBe(false);
    expect(sent.emails).toHaveLength(0);
  });

  it("is wired to the admin's allowance form, after the change is saved", async () => {
    const src = (await import("node:fs")).readFileSync("app/actions.ts", "utf8");
    const at = src.indexOf("export async function setAllowance");
    const body = src.slice(at, src.indexOf("\n}\n", at));
    expect(body.indexOf('rpc("set_allowance"')).toBeLessThan(body.indexOf("noticeMoreReadings("));
  });
});
