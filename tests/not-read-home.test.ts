import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOT_READ, NOT_READ_HOME } from "@/lib/copy";
import { brandOf } from "@/lib/sites";

// Made up sites on .test hosts only. Nothing is fetched: the site checks are faked.
const NOW = Date.parse("2026-12-23T06:00:00Z");
const DAY = 86_400_000;
type Doc = import("@/lib/not-read").NotReadDoc;
const entry = (site: string, more: Partial<Doc> = {}): Doc => ({
  id: site,
  slug: `${site}-terms`,
  url: `https://${site}/terms`,
  doc_type: "terms",
  status: "failed",
  error: "This site asks robots not to read that page.",
  created_at: new Date(NOW - 10 * DAY).toISOString(),
  industry: null,
  site_refused: true,
  refusal_reason: "robots_all",
  refusal_rule: "Disallow: /",
  refusal_others: null,
  refusal_checked_at: new Date(Date.now() - DAY).toISOString(),
  ...more,
});

const state = vi.hoisted(() => ({
  refused: [] as unknown[],
  viewer: null as null | { id: string; email: string; isAdmin: boolean; over18: boolean },
  left: 3 as number | null,
  on: true,
  checked: [] as string[],
  updates: [] as { id: unknown; value: Record<string, unknown> }[],
  views: [] as { document_id: string; views: number }[],
}));

vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/readings-switch", async (real) => ({ ...(await real<typeof import("@/lib/readings-switch")>()), readingsOn: () => state.on }));
vi.mock("@/lib/allowance", async (real) => ({ ...(await real<typeof import("@/lib/allowance")>()), freeReadingsLeft: async () => state.left }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ all: [], docs: [], upcoming: [], leagues: league.splitLeagues([]) }) };
});
vi.mock("@/lib/trending", async (real) => ({ ...(await real<typeof import("@/lib/trending")>()), trending: async () => [] }));
vi.mock("@/lib/fetch-doc", async (real) => ({
  ...(await real<typeof import("@/lib/fetch-doc")>()),
  checkedUrl: async (raw: string) => (state.checked.push(raw), new URL(raw)),
  robotsRule: async () => ({ allowed: false, for: "all", line: "Disallow: /", others: null }),
  tdmRule: async () => null,
}));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    from: (table: string) => ({
      select: () => {
        if (table === "document_views") return { in: async () => ({ data: state.views }) };
        const q = { eq: () => q, then: (ok: (v: unknown) => void) => ok({ data: state.refused, error: null }) };
        return q;
      },
      update: (value: Record<string, unknown>) => ({ eq: async (_k: string, id: unknown) => (state.updates.push({ id, value }), { error: null }) }),
    }),
  }),
}));

const { forHome, kindFromAddress, reservesText, recheckOld, shownTo, HOME_NOT_READ } = await import("@/lib/not-read");
const { default: Home } = await import("@/app/page");
const page = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));
const section = (html: string) => {
  const at = html.indexOf('id="not-read"');
  return at < 0 ? "" : html.slice(at, html.indexOf("</section>", at));
};
const member = { id: "u1", email: "tester@example.test", isAdmin: false, over18: false };

beforeEach(() => Object.assign(state, { refused: [entry("alpha.test"), entry("beta.test")], viewer: null, left: 3, on: true, checked: [], updates: [], views: [] }));

describe("which sites are listed (23 Dec 2026)", () => {
  it("lists refused sites that still block us, by name, and leaves out held ones and unchecked ones", () => {
    const docs = [entry("zeta.test"), entry("alpha.test"), entry("held.test", { industry: "Held" }), entry("new.test", { refusal_checked_at: null }), entry("open.test", { refusal_reason: null })];
    expect(shownTo(docs, false).map((d) => d.id)).toEqual(["alpha.test", "zeta.test"]);
  });

  it("never lists a site's home page, which is no document (23 Dec 2026)", () => {
    const docs = [entry("alpha.test"), entry("home.test", { url: "https://home.test/" }), entry("bare.test", { url: "https://bare.test" }), entry("query.test", { url: "https://query.test/?page=terms" })];
    expect(shownTo(docs, false).map((d) => d.id)).toEqual(["alpha.test", "query.test"]);
  });

  it("shows an entry tagged Gambling or Adult only to someone who ticked 18 or over", () => {
    const docs = [entry("bet.test", { industry: "Gambling" }), entry("club.test", { industry: "Adult" }), entry("shop.test")];
    expect(shownTo(docs, false).map((d) => d.id)).toEqual(["shop.test"]);
    expect(shownTo(docs, true).map((d) => d.id)).toEqual(["bet.test", "club.test", "shop.test"]);
  });

  it("puts on the home page only sites checked this week, six at most, and counts them all", () => {
    const docs = [...Array.from({ length: 8 }, (_, i) => entry(`site${i}.test`)), entry("old.test", { refusal_checked_at: new Date(Date.now() - 9 * DAY).toISOString() })];
    const home = forHome(docs, false);
    expect(home.rows).toHaveLength(HOME_NOT_READ);
    expect(home.rows.map((d) => d.id)).not.toContain("old.test");
    expect(home.total).toBe(9);
  });

  it("knows a site that reserves its text, from the reading or from the last check", () => {
    expect(reservesText({ error: "This site reserves its text from machine reading." })).toBe(true);
    expect(reservesText({ refusal_reason: "tdm" })).toBe(true);
    expect(reservesText({ error: "This site asks robots not to read that page.", refusal_reason: "robots_all" })).toBe(false);
  });

  it("checks old entries again in the nightly job, and leaves fresh ones alone", async () => {
    state.refused = [entry("fresh.test"), entry("old.test", { refusal_checked_at: new Date(Date.now() - 9 * DAY).toISOString() })];
    expect(await recheckOld({ from: () => ({ select: () => { const q = { eq: () => q, then: (ok: (v: unknown) => void) => ok({ data: state.refused, error: null }) }; return q; }, update: (value: Record<string, unknown>) => ({ eq: async (_k: string, id: unknown) => (state.updates.push({ id, value }), { error: null }) }) }) } as never)).toBe(1);
    expect(state.checked).toEqual(["https://old.test/terms"]);
    expect(state.updates.map((u) => u.id)).toEqual(["old.test"]);
    expect(state.updates[0].value).toMatchObject({ refusal_reason: "robots_all", refusal_rule: "Disallow: /" });
  });
});

describe("no visitor makes us fetch another site (the security audit, 27 Dec 2026)", () => {
  it("the list page reads stored checks only", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("app/not-read/page.tsx", "utf8");
    expect(src).not.toMatch(/recheck|checkRefusal|checkedUrl/);
  });

  it("the nightly job checks never-checked entries first", async () => {
    const old = (days: number) => new Date(Date.now() - days * DAY).toISOString();
    state.refused = [
      ...Array.from({ length: 12 }, (_, i) => entry(`old${i}.test`, { refusal_checked_at: old(8 + i) })),
      entry("new.test", { refusal_checked_at: null }),
    ];
    state.checked = [];
    state.updates = [];
    const db = { from: () => ({ select: () => { const q = { eq: () => q, then: (ok: (v: unknown) => void) => ok({ data: state.refused, error: null }) }; return q; }, update: (value: Record<string, unknown>) => ({ eq: async (_k: string, id: unknown) => (state.updates.push({ id, value }), { error: null }) }) }) };
    expect(await recheckOld(db as never)).toBe(10);
    expect(state.checked[0]).toBe("https://new.test/terms");
    expect(state.checked[1]).toBe("https://old11.test/terms");
  });
});

describe("the home page's short list (23 Dec 2026)", () => {
  it("comes last on the page, with its heading and lines", async () => {
    const html = (await page()).replace(/&#x27;/g, "'");
    expect(section(html)).toContain(`<h2>${NOT_READ_HOME.heading}</h2>`);
    expect(section(html)).toContain(NOT_READ_HOME.visitor.join(" "));
    expect(html.indexOf('id="not-read"')).toBeGreaterThan(html.indexOf("By industry") === -1 ? 0 : html.indexOf("By industry"));
    expect(html.slice(html.indexOf('id="not-read"')).match(/<section/g)?.length ?? 0).toBe(0);
  });

  // Moved 23 Dec 2026: a visitor gets each site's link too, through sign up, which brings them back to that site.
  it("asks a visitor to join, and links each site through sign up back to its page", async () => {
    const html = section(await page());
    expect(html).toContain(`>${NOT_READ_HOME.join}<`);
    // Pinned 24 Dec 2026: the PO's words, on the logo's pink.
    expect(NOT_READ_HOME.join).toBe("Join TermsRank");
    expect(html).toContain('class="btn join" href="/sign-up"');
    expect(html).toContain('href="/sign-up?next=%2Fd%2Falpha.test-terms"');
    expect(html).not.toContain('href="/d/alpha.test-terms"');
    expect(html).not.toContain(NOT_READ_HOME.cost);
  });

  // Pins moved 24 Dec 2026: the table became cards (option A, the PO and Grace).
  it("shows each site as a card: the brand and document on the front, why and the page on the back", async () => {
    const html = section(await page());
    expect(html).toContain(`<b>Alpha</b><span>Terms of service</span><i>${NOT_READ_HOME.card.tap}</i>`);
    // Pin moved 24 Dec 2026: the back is turned away (inert) rather than hidden, so the card can flip.
    expect(html).toMatch(/class="deny-back" inert=""/);
    expect(html).toContain(`>${NOT_READ_HOME.why.robots_all}<`);
    expect(html).toContain(`href="https://alpha.test/terms" target="_blank" rel="noopener nofollow">${NOT_READ_HOME.card.open}<`);
    // Pin moved 24 Dec 2026: no "Turn back"; the back carries the paste link and the page only (the PO).
    expect(html).not.toContain("Turn back");
    expect(html).not.toContain(">alpha.test<");
  });

  it("puts the join button above the cards, and the full list link below them", async () => {
    state.refused = Array.from({ length: 9 }, (_, i) => entry(`site${i}.test`));
    const html = section(await page());
    expect(html.indexOf(NOT_READ_HOME.join)).toBeLessThan(html.indexOf('class="deny-row"'));
    expect(html.indexOf(NOT_READ_HOME.all(9))).toBeGreaterThan(html.indexOf('class="deny-row"'));
  });

  it("names the brand from the address without its ending, unless a person named it (24 Dec 2026)", () => {
    expect(brandOf("https://www.social.test/privacy")).toBe("Social");
    expect(brandOf("https://shop.example.com.my/terms")).toBe("Example");
    expect(brandOf("https://www.auction.test/terms", "AuctionCo")).toBe("AuctionCo");
    expect(brandOf("https://www.auction.test/terms", "auction.test")).toBe("Auction");
  });

  it("gives a member a paste link on each site, and says what a paste costs", async () => {
    state.viewer = member;
    const html = section(await page());
    expect(html).toContain('href="/d/alpha.test-terms#paste"');
    expect(html.match(new RegExp(`>${NOT_READ.paste}<`, "g"))).toHaveLength(2);
    expect(html).toContain(NOT_READ_HOME.cost);
    expect(html).not.toContain(NOT_READ_HOME.join);
  });

  it("never invites anyone to paste a site that reserves its text", async () => {
    state.viewer = member;
    state.refused = [entry("alpha.test"), entry("reserved.test", { refusal_reason: "tdm", error: "This site reserves its text from machine reading." })];
    const html = section(await page());
    expect(html).toContain("reserved.test");
    expect(html).not.toContain('href="/d/reserved.test-terms#paste"');
    expect(html).toContain('href="/d/alpha.test-terms#paste"');
  });

  it("tells a member with no free readings left, instead of the links", async () => {
    state.viewer = member;
    state.left = 0;
    const html = section(await page());
    expect(html).toContain(NOT_READ_HOME.none);
    expect(html).not.toContain(`>${NOT_READ.paste}<`);
  });

  it("gives an admin the links and no cost line", async () => {
    state.viewer = { ...member, isAdmin: true };
    state.left = null;
    const html = section(await page());
    expect(html).toContain(`>${NOT_READ.paste}<`);
    expect(html).not.toContain(NOT_READ_HOME.cost);
    expect(html).not.toContain(NOT_READ_HOME.none);
  });

  it("invites no one while readings are off", async () => {
    state.on = false;
    let html = section(await page());
    expect(html).toContain("alpha.test");
    expect(html).not.toContain(NOT_READ_HOME.join);
    state.viewer = member;
    html = section(await page());
    expect(html).not.toContain(`>${NOT_READ.paste}<`);
    expect(html).not.toContain(NOT_READ_HOME.cost);
  });

  it("links to the full list only when there are more than it shows", async () => {
    expect(section(await page())).not.toContain('href="/not-read"');
    state.refused = Array.from({ length: 9 }, (_, i) => entry(`site${i}.test`));
    expect(section(await page())).toContain(`>${NOT_READ_HOME.all(9)}<`);
  });

  it("keeps a Gambling or Adult site to those who ticked 18 or over", async () => {
    state.refused = [entry("alpha.test"), entry("bet.test", { industry: "Gambling" })];
    expect(section(await page())).not.toContain("bet.test");
    state.viewer = { ...member, over18: true };
    expect(section(await page())).toContain("bet.test");
  });

  it("stays out of a search, and away when nothing is listed", async () => {
    expect(section(await page({ q: "alpha" }))).toBe("");
    state.refused = [];
    expect(section(await page())).toBe("");
  });

  // Pins moved 24 Dec 2026: cards in place of the table; the order is unchanged.
  it("lists the most looked up first, with why each site is listed (23 Dec 2026)", async () => {
    state.refused = [entry("alpha.test"), entry("beta.test", { refusal_reason: "server_403", error: "The site refused our reader." }), entry("gamma.test")];
    state.views = [
      { document_id: "gamma.test", views: 4 },
      { document_id: "beta.test", views: 2 },
      { document_id: "gamma.test", views: 3 },
    ];
    const html = section(await page());
    expect([...html.matchAll(/<b>([A-Za-z]+)<\/b>/g)].map((m) => m[1])).toEqual(["Gamma", "Beta", "Alpha"]);
    expect(html).toContain(NOT_READ_HOME.why.server_403);
    expect(html).toContain(NOT_READ_HOME.why.robots_all);
  });

  // Pins moved, 28 Dec 2026 (the reader lines, signed by the PO): what the site asks, or did, in "we" words.
  it("says why in plain words: what the site asks, or did when we tried (23 Dec 2026)", () => {
    expect(NOT_READ_HOME.why.robots_all).toBe("This site asks machines not to read it.");
    expect(NOT_READ_HOME.why.server_403).toBe("This site turned us away.");
    for (const words of Object.values(NOT_READ_HOME.why)) expect(words).toMatch(/^This site (asks|asked|turned|cited) .*\.$/);
    expect(Object.values(NOT_READ_HOME.why).join(" ")).not.toMatch(/robot|our reader|Reserved/i);
  });

  it("lists by name when the lookups cannot be read", async () => {
    state.refused = [entry("zeta.test"), entry("alpha.test")];
    state.views = null as never;
    const html = section(await page());
    expect([...html.matchAll(/<b>([A-Za-z]+)<\/b>/g)].map((m) => m[1])).toEqual(["Alpha", "Zeta"]);
  });

  it("speaks to a member without asking them to make an account", async () => {
    state.viewer = member;
    const html = section(await page()).replace(/&#x27;/g, "'");
    expect(html).toContain(NOT_READ_HOME.member.join(" "));
    expect(html).not.toContain(NOT_READ_HOME.visitor[0]);
  });

  it("calls a refused privacy policy a privacy policy, as its address says (23 Dec 2026)", async () => {
    expect(kindFromAddress("https://www.social.test/privacy/policy/", "terms")).toBe("privacy");
    expect(kindFromAddress("https://www.social.test/legal/terms", "terms")).toBe("terms");
    expect(kindFromAddress("https://www.social.test/datenschutz", "terms")).toBe("privacy");
    state.refused = [entry("social.test"), entry("social.test", { id: "p", slug: "social-privacy", url: "https://social.test/privacy/policy/" })];
    const html = section(await page());
    expect(html).toContain("Terms of service");
    expect(html).toContain("Privacy policy");
  });
});

describe("a name search finds sites that blocked our reader (23 Dec 2026)", () => {
  const found = (html: string) => {
    const at = html.indexOf('id="not-read-found"');
    return at < 0 ? "" : html.slice(at, html.indexOf("</section>", at));
  };

  it("lists a matching site with its paste link, in place of Not read yet", async () => {
    const html = (await page({ q: "alpha" })).replace(/&#x27;/g, "'");
    expect(found(html)).toContain(`<h3>${NOT_READ_HOME.heading}</h3>`);
    expect(found(html)).toContain(NOT_READ_HOME.visitor.join(" "));
    expect(found(html)).toContain(">Alpha<");
    expect(found(html)).not.toContain(">Beta<");
    expect(found(html)).toContain('href="/sign-up?next=%2Fd%2Falpha.test-terms"');
    expect(html).not.toContain("read anything called");
  });

  it("gives a member the paste link itself", async () => {
    state.viewer = member;
    const html = found(await page({ q: "alpha" })).replace(/&#x27;/g, "'");
    expect(html).toContain(NOT_READ_HOME.member.join(" "));
    expect(html).toContain('href="/d/alpha.test-terms#paste"');
  });

  it("still says Not read yet when nothing matches", async () => {
    const html = await page({ q: "gamma" });
    expect(found(html)).toBe("");
    expect(html).toContain("read anything called");
  });

  it("never shows a Gambling or Adult site to someone who has not ticked 18 or over", async () => {
    state.refused = [entry("bet.test", { industry: "Gambling" })];
    expect(found(await page({ q: "bet" }))).toBe("");
    state.viewer = { ...member, over18: true };
    expect(found(await page({ q: "bet" }))).toContain(">Bet<");
  });
});

describe("the cards keep their own class names (24 Dec 2026)", () => {
  // The site's .back and .paste rules centred the paste link and took the underlines off the card's back.
  it("never borrows a class the rest of the site styles", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("app/_ui/deny-cards.tsx", "utf8");
    expect(source).not.toMatch(/className="(back|front|paste)"/);
    const html = section(await page());
    expect(html).toContain('class="deny-paste"');
  });
});

describe("the cards flip and keep their shape (the PO, 24 Dec 2026)", () => {
  const css = () => import("node:fs").then((fs) => fs.readFileSync("app/globals.css", "utf8"));

  it("turns the card over in place, both faces in one card of fixed shape", async () => {
    const sheet = await css();
    expect(sheet).toMatch(/\.deny-card \{[^}]*aspect-ratio: 5 \/ 7;[^}]*perspective:/);
    expect(sheet).toMatch(/\.deny-flip \{[^}]*transition: transform/);
    expect(sheet).toContain(".deny-card[data-open] .deny-flip { transform: rotateY(180deg); }");
    expect(sheet).toMatch(/\.deny-card \.deny-front, \.deny-card \.deny-back \{ position: absolute; inset: 0;[^}]*backface-visibility: hidden;/);
  });

  it("draws the back as a white card with a fine edge, not a heavy frame", async () => {
    const sheet = await css();
    expect(sheet).toMatch(/\.deny-card \.deny-back \{[^}]*border: 1px solid var\(--card-edge\);[^}]*background: var\(--card-face\);/);
  });

  it("offers only the paste link and the page on the back", async () => {
    state.viewer = member;
    const html = section(await page());
    const back = html.slice(html.indexOf('class="deny-back"'), html.indexOf("</div>", html.indexOf('class="deny-back"')));
    expect([...back.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((m) => m[1])).toEqual([NOT_READ.paste, NOT_READ_HOME.card.open]);
    expect(back).not.toContain("<button");
  });
});

describe("the join button wears the logo's pink (Grace and the PO, 24 Dec 2026)", () => {
  it("uses the logo's own pink, with dark type, on this button only", async () => {
    const { readFileSync } = await import("node:fs");
    const sheet = readFileSync("app/globals.css", "utf8");
    const logo = readFileSync("app/_ui/logo-mark.tsx", "utf8");
    expect(sheet).toContain("--brand: #efc6da;");
    expect(logo).toContain('fill="#efc6da"');
    expect(sheet).toContain(".not-read-home > .btn.join { background: var(--brand); border-color: var(--brand); color: var(--ink); }");
    expect([...sheet.matchAll(/var\(--brand\)/g)]).toHaveLength(2);
  });
});
