import { beforeEach, describe, expect, it, vi } from "vitest";

// Offline: every address and every answer below is made up. Nothing leaves this machine.
vi.mock("node:dns/promises", () => ({
  lookup: async (host: string) => [{ address: host.startsWith("inside.") ? "10.0.0.5" : "93.184.216.34" }],
}));

type Answer = Response | "fail";
let routes: Record<string, Answer> = {};
const asked: string[] = [];
beforeEach(() => {
  routes = {};
  asked.length = 0;
  vi.stubGlobal("fetch", async (input: URL | string, init?: RequestInit) => {
    const at = String(input);
    // A fetch that followed redirects itself would skip our checks on the next address.
    if (init?.redirect !== "manual") throw new Error(`fetch of ${at} must follow redirects by hand`);
    asked.push(at);
    const answer = routes[at];
    if (answer === "fail") throw new Error("no answer");
    return answer ? answer.clone() : new Response("", { status: 404 });
  });
});

const { fetchDocument, Refused, robotsAllows, tdmReserved } = await import("@/lib/fetch-doc");

const page = `<html><title>Terms</title><body><p>${"These made up terms say very little. ".repeat(40)}</p></body></html>`;
const html = (body = page) => new Response(body, { status: 200, headers: { "content-type": "text/html" } });
const move = (to: string, status = 301) => new Response(null, { status, headers: { location: to } });
const refused = async (p: Promise<unknown>, words: RegExp) => {
  const e = await p.then(() => null, (x) => x);
  expect(e).toBeInstanceOf(Refused);
  expect(String(e?.message)).toMatch(words);
};

describe("robots.txt", () => {
  it("allows when there is no file", async () => {
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(true);
  });

  it("refuses when the file errors or does not answer", async () => {
    routes["https://shop.example/robots.txt"] = new Response("down", { status: 503 });
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
    routes["https://shop.example/robots.txt"] = "fail";
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
  });

  it("follows the file's own redirect, and refuses one into a private network", async () => {
    routes["https://shop.example/robots.txt"] = move("https://cdn.example/robots.txt");
    routes["https://cdn.example/robots.txt"] = new Response("User-agent: *\nDisallow: /terms", { status: 200 });
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
    routes["https://shop.example/robots.txt"] = move("https://inside.example/robots.txt");
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
    expect(asked).not.toContain("https://inside.example/robots.txt");
  });
});

describe("the text and data mining file", () => {
  it("refuses a path the site reserves, and nothing else", async () => {
    routes["https://shop.example/.well-known/tdmrep.json"] = new Response(
      JSON.stringify([
        { location: "/legal/*", "tdm-reservation": 1 },
        { location: "/blog/*", "tdm-reservation": 0 },
      ]),
      { status: 200 },
    );
    expect(await tdmReserved(new URL("https://shop.example/legal/terms"))).toBe(true);
    expect(await tdmReserved(new URL("https://shop.example/blog/post"))).toBe(false);
    expect(await tdmReserved(new URL("https://shop.example/help"))).toBe(false);
  });

  it("declares nothing when there is no file, or it is not a list", async () => {
    expect(await tdmReserved(new URL("https://shop.example/terms"))).toBe(false);
    routes["https://shop.example/.well-known/tdmrep.json"] = new Response("{", { status: 200 });
    expect(await tdmReserved(new URL("https://shop.example/terms"))).toBe(false);
  });

  it("stops a reading", async () => {
    routes["https://shop.example/.well-known/tdmrep.json"] = new Response(JSON.stringify([{ location: "/*", "tdm-reservation": 1 }]), { status: 200 });
    routes["https://shop.example/terms"] = html();
    await refused(fetchDocument("https://shop.example/terms"), /reserves its text/);
    expect(asked).not.toContain("https://shop.example/terms");
  });
});

describe("redirects", () => {
  it("reads a page after a plain redirect, and names where it ended", async () => {
    routes["https://shop.example/terms"] = move("/legal/terms");
    routes["https://shop.example/legal/terms"] = html();
    const got = await fetchDocument("https://shop.example/terms");
    expect(got.url).toBe("https://shop.example/legal/terms");
    expect(got.words).toBeGreaterThan(200);
  });

  it("checks robots.txt again on the new site", async () => {
    routes["https://shop.example/terms"] = move("https://legal.example/terms");
    routes["https://legal.example/robots.txt"] = new Response("User-agent: *\nDisallow: /", { status: 200 });
    routes["https://legal.example/terms"] = html();
    await refused(fetchDocument("https://shop.example/terms"), /asks robots not to read/);
    expect(asked).not.toContain("https://legal.example/terms");
  });

  it("refuses a redirect to a private address or to http", async () => {
    routes["https://shop.example/terms"] = move("https://inside.example/terms");
    await refused(fetchDocument("https://shop.example/terms"), /cannot read that address/);
    routes["https://shop.example/terms"] = move("http://shop.example/terms");
    await refused(fetchDocument("https://shop.example/terms"), /only read https/);
    expect(asked.some((a) => a.startsWith("https://inside.") || a.startsWith("http:"))).toBe(false);
  });

  it("gives up after five redirects", async () => {
    for (let i = 0; i < 7; i++) routes[`https://shop.example/r${i}`] = move(`/r${i + 1}`);
    await refused(fetchDocument("https://shop.example/r0"), /could not open/);
  });
});
