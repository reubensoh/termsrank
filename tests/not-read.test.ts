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

const { checkRefusal, isStale, mayList, serverDue, SERVER_CODES } = await import("@/lib/not-read");
const { NOT_READ } = await import("@/lib/copy");

beforeEach(() => {
  for (const k of Object.keys(FILES)) delete FILES[k];
});

describe("documents we did not read (21 Dec 2026)", () => {
  it("lists a robots.txt rule for every reader, with its line", async () => {
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: *\nDisallow: /legal/" };
    expect(await checkRefusal("https://shop.test/legal/terms")).toEqual({ reason: "robots_all", rule: "User-agent: * / Disallow: /legal/", others: 0 });
  });

  it("says when the rule names our reader alone", async () => {
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: TermsRankBot\nDisallow: /\n\nUser-agent: *\nAllow: /" };
    expect(await checkRefusal("https://shop.test/terms")).toEqual({ reason: "robots_ours", rule: "User-agent: TermsRankBot / Disallow: /", others: null });
  });

  it("lists a text and data mining reservation", async () => {
    FILES["https://shop.test/.well-known/tdmrep.json"] = { status: 200, text: JSON.stringify([{ location: "/*", "tdm-reservation": 1 }]) };
    expect(await checkRefusal("https://shop.test/terms")).toEqual({ reason: "tdm", rule: "tdmrep.json location: /*, tdm-reservation: 1", others: null });
  });

  it("never lists a site that publishes no rule, unless asked about its server: a rate limited robots file, a server error, or one that now allows reading", async () => {
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    FILES["https://shop.test/robots.txt"] = { status: 503, text: "" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    FILES["https://shop.test/robots.txt"] = { status: 429, text: "" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: *\nDisallow: /private/" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
  });

  it("lists anyone's refused link on a company's own site, until a pasted copy is read (22 Dec 2026)", () => {
    const d = { url: "https://shop.test/terms", status: "failed", site_refused: true };
    expect(mayList(d)).toBe(true);
    expect(mayList({ ...d, site_refused: false })).toBe(false);
    expect(mayList({ ...d, status: "done" })).toBe(false);
    expect(mayList({ ...d, url: "https://docs.google.com/document/d/x" })).toBe(false);
  });

  it("counts the named readers a robots file lets in when it shuts out every other (22 Dec 2026)", async () => {
    FILES["https://shop.test/robots.txt"] = {
      status: 200,
      text: "User-agent: *\nDisallow: /\n\nUser-agent: SearchBot\nUser-agent: OtherBot\nAllow: /\nDisallow: /home\n\nUser-agent: SearchBot\nAllow: /extra\n\nUser-agent: ShutBot\nDisallow: /",
    };
    expect(await checkRefusal("https://shop.test/terms")).toEqual({ reason: "robots_all", rule: "User-agent: * / Disallow: /", others: 2 });
  });

  it("lists a server that turned our reader away, asked again a day after the first (22 Dec 2026)", async () => {
    FILES["https://shop.test/terms"] = { status: 403, text: "" };
    expect(await checkRefusal("https://shop.test/terms")).toBeNull();
    expect(await checkRefusal("https://shop.test/terms", { server: true })).toEqual({ reason: "server_403", rule: "Server answer: 403 Forbidden", others: null });
    FILES["https://shop.test/terms"] = { status: 200, text: "" };
    expect(await checkRefusal("https://shop.test/terms", { server: true })).toBeNull();
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(serverDue(null, now)).toBe(false);
    expect(serverDue("2026-12-22T01:00:00Z", now)).toBe(false);
    expect(serverDue("2026-12-21T11:00:00Z", now)).toBe(true);
  });

  it("never asks a server for a page its robots file keeps us from", async () => {
    FILES["https://shop.test/robots.txt"] = { status: 200, text: "User-agent: *\nDisallow: /" };
    FILES["https://shop.test/terms"] = { status: 403, text: "" };
    expect((await checkRefusal("https://shop.test/terms", { server: true }))?.reason).toBe("robots_all");
  });

  it("checks an entry again once its check is a week old", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(isStale(null, now)).toBe(true);
    expect(isStale("2026-12-20T12:00:00Z", now)).toBe(false);
    expect(isStale("2026-12-13T12:00:00Z", now)).toBe(true);
  });

  it("keeps its words short, and has a reason for every block it lists (22 Dec 2026)", () => {
    for (const line of [NOT_READ.title, ...NOT_READ.intro, ...Object.values(NOT_READ.reasons), NOT_READ.others(87), NOT_READ.empty]) {
      for (const sentence of line.split(/(?<=[.?])\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(10);
      expect(line).not.toMatch(/[—–]/);
    }
    for (const code of SERVER_CODES) expect(NOT_READ.reasons[`server_${code}`]).toBeTruthy();
  });
});
