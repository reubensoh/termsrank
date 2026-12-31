import { beforeEach, describe, expect, it, vi } from "vitest";

// Offline: every address and every answer below is made up. Nothing leaves this machine.
vi.mock("node:dns/promises", () => ({
  lookup: async (host: string) => [{ address: host.startsWith("inside.") ? "10.0.0.5" : "93.184.216.34" }],
}));

type Answer = { status: number; headers?: Record<string, string>; body?: string } | "fail" | "private";
let routes: Record<string, Answer> = {};
const asked: string[] = [];
const signals: AbortSignal[] = [];
vi.mock("@/lib/net-get", async (real) => {
  const net = await real<typeof import("@/lib/net-get")>();
  return {
    ...net,
    // The one way out to the network. It never follows a redirect, so every hop comes back here.
    get: async (url: URL, opts: { signal: AbortSignal }) => {
      const at = url.toString();
      asked.push(at);
      signals.push(opts.signal);
      const answer = routes[at] ?? { status: 404 };
      if (answer === "fail") throw new Error("no answer");
      if (answer === "private") throw new net.PrivateAddress(url.hostname); // the name moved inside as we connected
      return {
        status: answer.status,
        header: (n: string) => answer.headers?.[n.toLowerCase()] ?? null,
        text: async (max: number) => (answer.body ?? "").slice(0, max),
        discard: () => {},
      };
    },
  };
});

beforeEach(() => {
  routes = {};
  asked.length = 0;
  signals.length = 0;
});

const { fetchDocument, globMatch, HomePage, Refused, robotsAllows, SiteRefused, tdmReserved } = await import("@/lib/fetch-doc");

const page = `<html><title>Terms</title><body><p>${"These made up terms say very little. ".repeat(40)}</p></body></html>`;
const html = (body = page): Answer => ({ status: 200, headers: { "content-type": "text/html" }, body });
const move = (to: string, status = 301): Answer => ({ status, headers: { location: to } });
const refused = async (p: Promise<unknown>, words: RegExp) => {
  const e = await p.then(() => null, (x) => x);
  expect(e).toBeInstanceOf(Refused);
  expect(String(e?.message)).toMatch(words);
};

describe("robots.txt", () => {
  it("allows when there is no file", async () => {
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(true);
  });

  it("refuses when the file errors, asks us to slow down, or does not answer", async () => {
    for (const answer of [{ status: 503 }, { status: 429 }, "fail"] as Answer[]) {
      routes["https://shop.example/robots.txt"] = answer;
      expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
    }
  });

  it("reads Allow, Disallow, wildcards and the end mark", async () => {
    routes["https://shop.example/robots.txt"] = { status: 200, body: "User-agent: *\nDisallow: /legal/*.pdf$\nDisallow: /private\nAllow: /private/terms" };
    const ok = (p: string) => robotsAllows(new URL(`https://shop.example${p}`));
    expect(await ok("/legal/terms.pdf")).toBe(false);
    expect(await ok("/legal/terms.pdf.html")).toBe(true);
    expect(await ok("/private/data")).toBe(false);
    expect(await ok("/private/terms")).toBe(true);
    expect(await ok("/terms")).toBe(true);
  });

  it("counts every group that names us, or else every group for all robots", async () => {
    const ok = async (body: string, path = "/terms") => {
      routes["https://shop.example/robots.txt"] = { status: 200, body };
      return robotsAllows(new URL(`https://shop.example${path}`));
    };
    expect(await ok("User-agent: *\nAllow: /\n\nUser-agent: *\nDisallow: /terms")).toBe(false);
    expect(await ok("User-agent: TermsRankBot/1.0\nDisallow: /a\n\nUser-agent: termsrankbot\nDisallow: /terms")).toBe(false);
    expect(await ok("User-agent: TermsRankBot\nAllow: /\n\nUser-agent: *\nDisallow: /")).toBe(true);
  });

  it("reads one path the same however it is spelled", async () => {
    routes["https://shop.example/robots.txt"] = { status: 200, body: "User-agent: *\nDisallow: /règles\nDisallow: /%7Eold\nDisallow: /pay$now" };
    for (const path of ["/règles", "/r%c3%a8gles", "/~old", "/%7eold", "/pay$now", "/pay%24now"]) expect(await robotsAllows(new URL(`https://shop.example${path}`)), path).toBe(false);
  });

  it("follows the file's own redirect, and refuses one into a private network", async () => {
    routes["https://shop.example/robots.txt"] = move("https://cdn.example/robots.txt");
    routes["https://cdn.example/robots.txt"] = { status: 200, body: "User-agent: *\nDisallow: /terms" };
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
    routes["https://shop.example/robots.txt"] = move("https://inside.example/robots.txt");
    expect(await robotsAllows(new URL("https://shop.example/terms"))).toBe(false);
    expect(asked).not.toContain("https://inside.example/robots.txt");
  });
});

describe("the text and data mining file", () => {
  it("refuses a path the site reserves, and nothing else", async () => {
    routes["https://shop.example/.well-known/tdmrep.json"] = {
      status: 200,
      body: JSON.stringify([
        { location: "/legal/*", "tdm-reservation": 1 },
        { location: "/blog/*", "tdm-reservation": 0 },
      ]),
    };
    expect(await tdmReserved(new URL("https://shop.example/legal/terms"))).toBe(true);
    expect(await tdmReserved(new URL("https://shop.example/blog/post"))).toBe(false);
    expect(await tdmReserved(new URL("https://shop.example/help"))).toBe(false);
  });

  it("matches from the start of a path, and the first rule that matches decides", async () => {
    const reserved = async (rules: unknown[], path: string) => {
      routes["https://shop.example/.well-known/tdmrep.json"] = { status: 200, body: JSON.stringify(rules) };
      return tdmReserved(new URL(`https://shop.example${path}`));
    };
    const rule = (location: string, value: unknown = 1) => ({ location, "tdm-reservation": value });
    expect(await reserved([rule("/")], "/legal/terms")).toBe(true); // the standard's own first example
    expect(await reserved([rule("/legal/")], "/legal/terms")).toBe(true);
    expect(await reserved([rule("*.html$")], "/legal/terms.html?a=1")).toBe(true);
    expect(await reserved([rule("/legal/terms", 0), rule("/")], "/legal/terms")).toBe(false);
    expect(await reserved([rule("/"), rule("/legal/terms", 0)], "/legal/terms")).toBe(true);
    expect(await reserved([null, rule("/blog")], "/legal/terms")).toBe(false);
  });

  it("is obeyed in the answer's own header, even sent twice", async () => {
    routes["https://shop.example/terms"] = { status: 200, headers: { "content-type": "text/html", "tdm-reservation": "1, 1" }, body: page };
    await refused(fetchDocument("https://shop.example/terms"), /reserves its text/);
  });

  it("declares nothing when there is no file, or it is not a list", async () => {
    expect(await tdmReserved(new URL("https://shop.example/terms"))).toBe(false);
    routes["https://shop.example/.well-known/tdmrep.json"] = { status: 200, body: "{" };
    expect(await tdmReserved(new URL("https://shop.example/terms"))).toBe(false);
  });

  it("stops a reading", async () => {
    routes["https://shop.example/.well-known/tdmrep.json"] = { status: 200, body: JSON.stringify([{ location: "/*", "tdm-reservation": 1 }]) };
    routes["https://shop.example/terms"] = html();
    await refused(fetchDocument("https://shop.example/terms"), /reserves its text/);
    await expect(fetchDocument("https://shop.example/terms")).rejects.toBeInstanceOf(SiteRefused);
    expect(asked).not.toContain("https://shop.example/terms");
  });
});

describe("a site's patterns", () => {
  it("can never stall the server", () => {
    const started = performance.now();
    expect(globMatch("/*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*b", "/" + "a".repeat(5000))).toBe(false);
    expect(globMatch("/" + "*".repeat(5000) + "x", "/" + "a".repeat(5000))).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("match a star as any run of characters, and nothing else as special", () => {
    expect(globMatch("/legal/*", "/legal/terms")).toBe(true);
    expect(globMatch("/a.b", "/axb")).toBe(false);
    expect(globMatch("/(x)+", "/(x)+")).toBe(true);
  });
});

describe("an address", () => {
  it.each(["https://www.shop.example@other.example/terms", "https://me:pass@shop.example/terms", "https://shop.example:8443/terms", `https://shop.example/${"a".repeat(5000)}`])("is refused: %.60s", async (at) => {
    await refused(fetchDocument(at), /cannot read that address/);
    expect(asked).toEqual([]);
  });

  it("we leave out is never asked, even through a redirect", async () => {
    await refused(fetchDocument("https://left-out.test/tos"), /cannot read that address/);
    expect(asked).toEqual([]);
    routes["https://shop.example/terms"] = move("https://left-out.test/tos");
    await refused(fetchDocument("https://shop.example/terms"), /cannot read that address/);
    expect(asked.filter((a) => a.includes("left-out"))).toEqual([]);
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

  it("asks a site for its files once, however often a redirect returns there", async () => {
    routes["https://shop.example/terms"] = move("/legal/terms");
    routes["https://shop.example/legal/terms"] = html();
    await fetchDocument("https://shop.example/terms");
    expect(asked.filter((a) => a === "https://shop.example/robots.txt")).toHaveLength(1);
    expect(asked.filter((a) => a.endsWith("tdmrep.json"))).toHaveLength(1);
  });

  it("checks robots.txt again on the new site", async () => {
    routes["https://shop.example/terms"] = move("https://legal.example/terms");
    routes["https://legal.example/robots.txt"] = { status: 200, body: "User-agent: *\nDisallow: /" };
    routes["https://legal.example/terms"] = html();
    await refused(fetchDocument("https://shop.example/terms"), /asks robots not to read/);
    await expect(fetchDocument("https://shop.example/terms")).rejects.toBeInstanceOf(SiteRefused);
    expect(asked).not.toContain("https://legal.example/terms");
  });

  it("refuses a redirect to a private address, to http, or to nowhere", async () => {
    routes["https://shop.example/terms"] = move("https://inside.example/terms");
    await refused(fetchDocument("https://shop.example/terms"), /cannot read that address/);
    routes["https://shop.example/terms"] = move("http://shop.example/terms");
    await refused(fetchDocument("https://shop.example/terms"), /only read https/);
    routes["https://shop.example/terms"] = move("https://[");
    await refused(fetchDocument("https://shop.example/terms"), /not a full web address/);
    expect(asked.some((a) => a.startsWith("https://inside.") || a.startsWith("http:"))).toBe(false);
  });

  it("refuses a name that moves inside the network as we connect", async () => {
    routes["https://shop.example/terms"] = "private";
    await refused(fetchDocument("https://shop.example/terms"), /cannot read that address/);
  });

  it("treats a redirect with no address as a page we could not open", async () => {
    routes["https://shop.example/terms"] = { status: 302 };
    await refused(fetchDocument("https://shop.example/terms"), /could not open/);
  });

  it("gives up after five redirects", async () => {
    for (let i = 0; i < 7; i++) routes[`https://shop.example/r${i}`] = move(`/r${i + 1}`);
    await refused(fetchDocument("https://shop.example/r0"), /could not open/);
  });

  it("runs every request of one attempt under a time limit", async () => {
    routes["https://shop.example/terms"] = html();
    await fetchDocument("https://shop.example/terms");
    expect(signals.length).toBeGreaterThan(0);
    for (const s of signals) expect(s).toBeInstanceOf(AbortSignal);
  });
});

describe("a page that is not terms or a privacy policy (22 Dec 2026)", () => {
  const filler = "Welcome to our made up shop. We sell made up things. ".repeat(40);
  it("names the site's own legal pages instead of reading it", async () => {
    routes["https://shop.example/"] = html(`<html><title>Shop</title><body><p>${filler}</p><footer><a href="/terms">Terms</a><a href="/privacy">Privacy</a></footer></body></html>`);
    const e = await fetchDocument("https://shop.example/").then(() => null, (x) => x);
    expect(e).toBeInstanceOf(HomePage);
    expect(e.found).toEqual({ terms: "https://shop.example/terms", privacy: "https://shop.example/privacy" });
  });

  it("says so when it links to none, before any reading", async () => {
    routes["https://shop.example/"] = html(`<html><title>Shop</title><body><p>${filler}</p></body></html>`);
    await refused(fetchDocument("https://shop.example/"), /could not find its terms/);
  });
});
