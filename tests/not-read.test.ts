import { describe, expect, it, vi, beforeEach } from "vitest";

// Made-up sites on .test hosts only. The network is replaced: robots.txt and tdmrep.json come from FILES.
const FILES: Record<string, { status: number; text: string }> = {};
vi.mock("@/lib/net-get", async (orig) => {
  const real = await orig<typeof import("@/lib/net-get")>();
  return {
    ...real,
    get: async (url: URL) => {
      const f = FILES[url.toString()] ?? { status: 404, text: "" };
      return { status: f.status, header: () => null, text: async () => f.text, discard: () => {} };
    },
  };
});
vi.mock("node:dns/promises", () => ({ lookup: async () => [{ address: "93.184.216.34", family: 4 }] }));

const { checkRefusal, isStale, mayList } = await import("@/lib/not-read");
const { NOT_READ } = await import("@/lib/copy");

beforeEach(() => {
  for (const k of Object.keys(FILES)) delete FILES[k];
});

describe("documents we did not read (21 Dec 2026)", () => {
  it("lists a robots.txt rule for every reader, with its line", async () => {
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: *\nDisallow: /legal/" };
    expect(await checkRefusal("https://shop.test/legal/terms")).toEqual({ reason: "robots_all", rule: "User-agent: * / Disallow: /legal/" });
  });

  it("says when the rule names our reader alone", async () => {
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: TermsRankBot\nDisallow: /\n\nUser-agent: *\nAllow: /" };
    expect(await checkRefusal("https://shop.test/terms")).toEqual({ reason: "robots_ours", rule: "User-agent: TermsRankBot / Disallow: /" });
  });

  it("lists a text and data mining reservation", async () => {
    FILES["https://shop.test/.well-known/tdmrep.json"] = { status: 200, text: JSON.stringify([{ location: "/*", "tdm-reservation": 1 }]) };
    expect(await checkRefusal("https://shop.test/terms")).toEqual({ reason: "tdm", rule: "tdmrep.json location: /*, tdm-reservation: 1" });
  });

  it("never lists a site that publishes no rule: a refusal, a rate limit, a server error, or one that now allows reading", async () => {
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    FILES["https://shop.test/robots.txt"] = { status: 503, text: "" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    FILES["https://shop.test/robots.txt"] = { status: 429, text: "" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: *\nDisallow: /private/" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
  });

  it("lists only links an admin added, on a company's own site", () => {
    const admins = new Set(["a1"]);
    const d = { url: "https://shop.test/terms", status: "failed", site_refused: true, created_by: "a1" };
    expect(mayList(d, admins)).toBe(true);
    expect(mayList({ ...d, created_by: "stranger" }, admins)).toBe(false);
    expect(mayList({ ...d, created_by: null }, admins)).toBe(false);
    expect(mayList({ ...d, site_refused: false }, admins)).toBe(false);
    expect(mayList({ ...d, status: "done" }, admins)).toBe(false);
    expect(mayList({ ...d, url: "https://docs.google.com/document/d/x" }, admins)).toBe(false);
  });

  it("checks an entry again once its check is a week old", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(isStale(null, now)).toBe(true);
    expect(isStale("2026-12-20T12:00:00Z", now)).toBe(false);
    expect(isStale("2026-12-13T12:00:00Z", now)).toBe(true);
  });

  it("keeps its words short, with no reason that guesses at a motive", () => {
    for (const line of [NOT_READ.title, ...NOT_READ.intro, ...Object.values(NOT_READ.reasons)]) {
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(line).not.toMatch(/refused|turned|away|block/i);
    }
  });
});
