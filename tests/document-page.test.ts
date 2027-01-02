import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Made up documents and readings: no real company, no fetched text.
type Doc = { id: string; slug: string; company: string; title: string; doc_type: "terms" | "privacy"; service_kind: string; industry: string; score: { value: number; ranked: boolean }; clarity: number | null };
const mk = (id: string, value: number, doc_type: Doc["doc_type"], service_kind: string, clarity: number | null = null): Doc => ({
  id,
  slug: id,
  company: `Sample ${id}`,
  title: "Doc",
  doc_type,
  service_kind,
  industry: "Samples",
  score: { value, ranked: true },
  clarity,
});
const docs = [
  // Clarity 40 to 80 in consumer terms: a clarity median of 60. Business privacy has none.
  ...[90, 80, 70, 60, 50].map((v, i) => mk(`ct${i}`, v, "terms", "consumer", 40 + i * 10)),
  // Scored so the median of all seven (80) differs from consumer terms' own (70).
  mk("bp0", 99, "privacy", "business"),
  mk("bp1", 95, "privacy", "business"),
];

const reading = (id: string, doc_type: string, service_kind: string) => ({
  id,
  slug: id,
  status: "done",
  company: `Sample ${id}`,
  title: "Doc",
  url: "https://example.com/doc",
  doc_type,
  service_kind,
  industry: "Samples",
  read_at: "2026-12-10T00:00:00Z",
  own_date: "1 December 2026",
  word_count: 1000,
  model: "test-model",
  prompt_version: "test",
  clarity: null,
  other_docs: [],
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "N", finding: "It says nothing on this point.", quotes: [] })),
});

const current = {
  doc: reading("ct1", "terms", "consumer") as Record<string, unknown> | null,
  behind: null as Record<string, unknown> | null,
  viewer: null as { id: string; isAdmin: boolean } | null,
  on: true,
  all: null as null | Record<string, unknown>[],
};
vi.mock("@/app/actions", () => ({ pasteOwn: vi.fn(), readPasted: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
// Each opening comes from another address, so the half-hour rule for one person reopening a page never applies here.
vi.mock("next/headers", () => {
  let n = 0;
  return { headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (test reader)", "x-forwarded-for": `198.51.100.${(n++ % 250) + 1}` }) };
});
vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => current.on }));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => current.viewer,
  // The server key sees every row: what is behind the guard, or else the row the visitor sees.
  serverClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: current.behind ?? current.doc }) }) }) }) }),
  visitorClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: current.doc }) }) }) }),
  }),
}));
vi.mock("@/app/_ui/live", () => ({ Live: () => null }));
const subs: { slug: string; title: string; doc_type: string }[] = [];
vi.mock("@/lib/sub-shown", async (real) => ({ ...(await real<typeof import("@/lib/sub-shown")>()), subDocumentsOf: async () => subs, shownSub: async () => null }));
vi.mock("@/app/_ui/open-all", () => ({ OpenAll: () => null }));
vi.mock("@/lib/league", async (real) => {
  const league = await real<typeof import("@/lib/league")>();
  return { ...league, loadLeague: async () => ({ all: (current.all ?? docs) as never[], docs, upcoming: [], leagues: league.splitLeagues(docs) }) };
});
const { default: Page } = await import("@/app/d/[slug]/page");
const render = async (doc: ReturnType<typeof reading>) => {
  current.doc = doc;
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: doc.slug }), searchParams: Promise.resolve({}) } as never));
};

describe("the document page", () => {
  it("gives the place in the document's own league", async () => {
    const html = await render(reading("ct1", "terms", "consumer"));
    // Pin moved 26 Dec 2026: "Ranked" leads, and the median sits under the place (the PO).
    // Pin moved 26 Dec 2026: no link on the heading, and the median is the industry's (the art director, via the PO).
    expect(html).toContain('<p class="score-head">Protection score</p>');
    expect(html).toContain('<p class="rank"><b>2nd of 5 consumer terms of service.</b></p><p class="scored">Industry median 70.0</p>');
    expect(html).toContain("left:70%");
    expect(html).toContain('<a aria-label="Back" class="arrow" href="/">←</a>');
    expect(html).not.toContain("League table");
  });

  it("shows its own industry's median, and none when that industry has fewer than 5 in the table (26 Dec 2026)", async () => {
    // The five consumer terms are all in Samples. A consumer terms document in another industry has no median beside it.
    const html = await open({ ...reading("ct1", "terms", "consumer"), industry: "Games" });
    expect(html).toContain("2nd of 5 consumer terms of service.");
    expect(html).not.toContain("median");
    expect(html).not.toContain("left:70%");
  });

  it("leads back to its own league, and shows no median for a small one", async () => {
    const html = await render(reading("bp1", "privacy", "business"));
    expect(html).toContain("2nd of 2 business privacy policies.");
    expect(html).not.toContain("Median");
    expect(html).not.toContain("<u ");
    expect(html).toContain('<a aria-label="Back" class="arrow" href="/?for=business&amp;kind=privacy">←</a>');
  });

  it("heads the eight points with how many of them count (26 Dec 2026)", async () => {
    const html = await render(reading("ct0", "terms", "consumer"));
    expect(html).toMatch(/<h2 class="ask">Scored on \d of 8 points<\/h2>/);
    expect(html).not.toContain("own words");
    expect(html).not.toContain("What did you agree to?");
  });
});

const open = async (doc: Record<string, unknown> | null, viewer: typeof current.viewer = null, problem?: string) => {
  Object.assign(current, { doc, viewer });
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: "x" }), searchParams: Promise.resolve(problem ? { problem } : {}) } as never));
};

describe("a document with more to say", () => {
  it("names its parent company, when a person has set one", async () => {
    expect(await open({ ...reading("ct1", "terms", "consumer"), parent: "Alpha" })).toContain("Parent company: Alpha.");
    expect(await open(reading("ct1", "terms", "consumer"))).not.toContain("Parent company");
  });

  it("shows the quote a parent company rests on, when the reader found it (21 Dec 2026)", async () => {
    const quote = "The Alpha Service is provided to you by Alpha Holdings Ltd.";
    const provided = await open({ ...reading("ct1", "terms", "consumer"), parent: "Alpha", parent_quote: quote, parent_kind: "provides" });
    expect(provided).toContain(`<mark>${quote}</mark>`);
    expect(provided).toContain("Provided by Alpha.");
    expect(provided).not.toContain("Parent company");
    expect(await open({ ...reading("ct1", "terms", "consumer"), parent: "Alpha", parent_quote: "Beta is a subsidiary of Alpha Holdings Ltd.", parent_kind: "owns" })).toContain("Owned by Alpha.");
  });

  it("says who the document is for, with the quote it rests on, when it names a place (21 Dec 2026)", async () => {
    const quote = "These Terms apply to you if you live in Singapore.";
    const html = await open({ ...reading("ct1", "terms", "consumer"), applies_to: "Singapore", region_quote: quote });
    expect(html).toContain("For people in Singapore.");
    expect(html).toContain(`<mark>${quote}</mark>`);
    expect(await open({ ...reading("ct1", "terms", "consumer"), applies_to: "United Kingdom, Ireland" })).toContain("For people in the United Kingdom and Ireland.");
    // The PO, 23 Dec 2026: a flag for each place at the top of the page.
    const flagged = await open({ ...reading("ct1", "terms", "consumer"), applies_to: "United Kingdom, Ireland" });
    expect(flagged).toContain("🇬🇧</span> UK");
    expect(flagged).toContain("🇮🇪</span> IE");
    expect(await open(reading("ct1", "terms", "consumer"))).not.toContain('class="flags"');
    expect(await open(reading("ct1", "terms", "consumer"))).not.toContain("For people in");
  });

  it("says when it takes effect, and shows no place until then", async () => {
    const html = await open({ ...reading("new", "terms", "consumer"), effective_on: "2999-01-01" });
    expect(html).toContain("This version takes effect on 1 January 2999. It is not ranked yet.");
    expect(html).toContain('<span class="from">From 1 January 2999</span>');
    expect(html).not.toMatch(/\d+(st|nd|rd|th) of \d+ in/);
    expect(await open({ ...reading("ct1", "terms", "consumer"), effective_on: "2020-01-01" })).not.toContain("takes effect on");
  });
});

describe("the paste box on a failed link", () => {
  const failed = { ...reading("ct1", "terms", "consumer"), status: "failed", error: "We found too little text on that page.", created_by: "tester", site_refused: false, paste_count: 0 };
  const tester = { id: "tester", isAdmin: false };

  it("is there for the tester who added the link, with any problem said", async () => {
    const html = await open(failed, tester, "short");
    expect(html).toContain("<textarea");
    expect(html).toContain("That&#x27;s a bit short. We need at least 200 words."); // signed 27 Dec 2026
  });

  it("is there when the site refused our reader too: a person copies the page", async () => {
    expect(await open({ ...failed, site_refused: true }, tester)).toContain("<textarea");
  });

  it("counts a lookup on a page whose site blocks our reader, never an admin's, and on no other failed page (23 Dec 2026)", async () => {
    const { after } = await import("next/server");
    const calls = () => vi.mocked(after).mock.calls.length;
    let before = calls();
    await open({ ...failed, site_refused: true });
    expect(calls()).toBe(before + 1);
    before = calls();
    await open({ ...failed, site_refused: true }, { id: "admin", isAdmin: true });
    await open(failed, tester);
    expect(calls()).toBe(before);
  });

  it("is not there when the site reserves its text from machine reading (23 Dec 2026)", async () => {
    const reserved = { ...failed, site_refused: true, error: "This site reserves its text from machine reading." };
    expect(await open(reserved, tester)).not.toContain("<textarea");
  });

  it("is not there for anyone else, after three tries, or with readings off", async () => {
    expect(await open(failed)).not.toContain("<textarea");
    expect(await open(failed, { id: "other", isAdmin: false })).not.toContain("<textarea");
    expect(await open({ ...failed, paste_count: 3 }, tester)).not.toContain("<textarea");
    current.on = false;
    expect(await open(failed, tester)).not.toContain("<textarea");
    current.on = true;
  });
});

// Signed by the PO, 27 Dec 2026: warmer words after a link, always with a reason.
describe("the words after a failed link", () => {
  const failed = { ...reading("ct1", "terms", "consumer"), status: "failed", error: "We found too little text on that page.", created_by: "tester", site_refused: false, paste_count: 0 };
  const tester = { id: "tester", isAdmin: false };

  it("thank the person who added it, and say it cost nothing, only where the AI never answered", async () => {
    expect(await open(failed, tester)).toContain("Thanks for trying. This cost you nothing.");
    expect(await open({ ...failed, ai_used: true }, tester)).not.toContain("free reading");
    expect(await open(failed, { id: "other", isAdmin: false })).not.toContain("free reading");
    expect(await open(failed)).not.toContain("free reading");
  });

  it("give the reason in the new words, with the way back in words", async () => {
    const html = await open(failed, tester);
    expect(html).toContain("That page has very little text on it.");
    expect(html).toContain("Some sites don&#x27;t let us in, or need a browser.");
    expect(html).not.toContain("Got the page with the full text");
    expect(html).toContain(">Back to the leaderboard.</a>");
    expect(html).not.toContain("We found too little text");
  });

  it("say why a member cannot paste, rather than show nothing", async () => {
    expect(await open({ ...failed, paste_count: 3 }, tester)).toContain("This page has had all its pastes for now.");
    expect(await open(failed, { id: "other", isAdmin: false })).toContain("Only whoever added this link can paste for it.");
    const reserved = await open({ ...failed, site_refused: true, error: "This site reserves its text from machine reading." }, tester);
    expect(reserved).toContain("Pasting isn&#x27;t open for it either.");
  });

  it("point to the paste box under a site that kept our reader out", async () => {
    const html = await open({ ...failed, site_refused: true, error: "The site refused our reader." }, tester);
    // Pin moved 29 Dec 2026 (Grace): above the paste box, the reason is left to the box's opener.
    expect(html).not.toContain("That site wouldn&#x27;t let us in.");
    // Pin moved 29 Dec 2026: the paste section now opens with why pasting helps; "You can paste the text yourself
    // below." is gone.
    expect(html).toContain("Some sites don&#x27;t let us in, or need a browser. Copy the whole page and paste it here.");
    expect(html).not.toContain("paste the text yourself");
  });

  it("say nothing about cost when the search box opens a link we held (the PO, 28 Dec 2026)", async () => {
    Object.assign(current, { doc: reading("ct1", "terms", "consumer"), viewer: null });
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: "x" }), searchParams: Promise.resolve({ seen: "1" }) } as never));
    expect(html).not.toContain("already read this one");
    expect(html).not.toContain("so it&#x27;s free");
  });
});

describe("a reading that waits for an admin", () => {
  it("tells its owner, and shows everyone else one line", async () => {
    expect(await open({ ...reading("ct1", "terms", "consumer"), awaiting_check: true }, { id: "tester", isAdmin: false })).toContain("Until then, you&#x27;ll find it in your account. Thank you for adding it.</p>"); // pin moved 28 Dec 2026
    current.behind = { industry: "Other", awaiting_check: true };
    const html = await open(null);
    // Pins moved 28 Dec 2026: the heading and one paragraph, and no thanks to anyone but the member who added it.
    expect(html).toContain("<p><strong>Not published yet</strong></p>");
    expect(html).toContain("Before we publish this reading, we&#x27;ll take a closer look at the page it came from. There&#x27;s no fixed time for this.</p>");
    expect(html).not.toContain("Thank you for adding it.");
    expect(html).not.toContain("Sample");
    current.behind = null;
  });
});

describe("the lines under a document's title", () => {
  // Pin moved, 22 Dec 2026: the PO cut the two date lines from under the title. About this reading gives both.
  it("give no dates, since About this reading has them, and do not repeat the banner", async () => {
    const html = await open({ ...reading("ct1", "terms", "consumer"), own_date: "Effective: May 30, 2025", read_at: "2026-12-14T09:00:00Z" });
    expect(html).not.toContain("Document dated:");
    expect(html).not.toContain("Read on:");
    expect(html).toContain("<dt>Read on</dt><dd>14 December 2026</dd><dt>Document dated</dt><dd>30 May 2025</dd>");
    expect(html).toContain("Think we got something wrong?");
    expect(html).not.toContain("Our AI can be wrong");
    expect(await open({ ...reading("ct1", "terms", "consumer"), own_date: null })).toContain("<dt>Document dated</dt><dd>No date given</dd>");
  });
});

describe("two versions of one document", () => {
  const old = { ...reading("ct1", "terms", "consumer"), url: "https://shop.test/terms", replaces: null, effective_on: null };
  const next = { ...reading("new", "terms", "consumer"), url: "https://shop.test/terms2027", replaces: "ct1", effective_on: "2027-01-01" };
  const at = async (day: string, doc: Record<string, unknown>) => {
    vi.useFakeTimers({ now: new Date(`${day}T00:00:00Z`), toFake: ["Date"] });
    current.all = [old, next];
    const html = await open(doc);
    current.all = null;
    vi.useRealTimers();
    return html;
  };

  it("point at each other before the date, each with its own source", async () => {
    const before = await at("2026-12-31", old);
    expect(before).toContain("A new version takes effect on 1 January 2027.");
    expect(before).toContain('<a href="/d/new">See the new version</a>');
    expect(before).not.toContain("Replaced");
    const coming = await at("2026-12-31", next);
    expect(coming).toContain('<a href="/d/ct1">See the version in force now</a>');
    expect(coming).toContain('<p class="kind"><a href="https://shop.test/terms2027"');
  });

  it("swap on the date: the old says it is replaced, and the new points at the plain page", async () => {
    const was = await at("2027-01-01", old);
    expect(was).toContain('<span class="from">Replaced on 1 January 2027</span>');
    expect(was).toContain("A newer version has replaced this one.");
    const now = await at("2027-01-01", next);
    expect(now).toContain('<p class="kind"><a href="https://shop.test/terms"');
    expect(now).toContain('<a href="/d/ct1">See the version it replaced</a>');
    expect(now).not.toContain("not ranked yet");
  });
});

describe("the score band and the share row", () => {
  it("counts the points the score is made of, so one looked for and not found still counts", async () => {
    const doc = reading("ct1", "terms", "consumer");
    // Terms are marked on 1 and 5 to 8. Here 2 to 5 are not found: only 5 of them counts.
    const points = doc.points.map((p) => (p.n >= 2 && p.n <= 5 ? { ...p, label: "X" } : p));
    const html = await open({ ...doc, points });
    // Pin moved 26 Dec 2026: it heads the eight points, and leaves the score panel (the PO).
    expect(html).toContain('<h2 class="ask">Scored on 5 of 8 points</h2>');
    expect(html.split("Scored on 5 of 8").length).toBe(2);
  });

  it("names every share icon for a screen reader", async () => {
    const html = await open(reading("ct1", "terms", "consumer"));
    const row = html.slice(html.indexOf('<p class="share">'), html.indexOf("</header>"));
    expect(row.match(/<svg/g)).toHaveLength(3);
    expect(row).toContain('<span class="sr">Copy link</span>');
    for (const name of ["LinkedIn", "X"]) expect(row).toContain(`aria-label="${name}"`);
  });
});

describe("clarity", () => {
  // Grade 13 scores 50, 20 words a sentence 75, 25.2 minutes 70, 4 headings in 1,000 words 67, defined terms 100.
  const measures = { v: 2, words: 6000, sentences: 300, meanSentenceWords: 20, grade: 13, headings: 24, headingsPer1000: 4, definedTerms: 3, minutesToRead: 25.2 };

  it("shows no clarity median for a table with fewer than 5 documents that have clarity (24 Dec 2026)", async () => {
    const html = await open({ ...reading("bp1", "privacy", "business"), clarity: 12, clarity_measures: measures });
    expect(html).toContain('<div class="big lite num">65.8<small> / 100</small></div></div>');
    expect(html).not.toContain("Median");
  });

  it("shows the score and the sums behind it, from the measures kept", async () => {
    const html = await open({ ...reading("ct1", "terms", "consumer"), clarity: 12, clarity_measures: measures });
    // (50×2 + 75 + 70 + 67 + 100×0.5) ÷ 5.5 = 65.8. The AI's old number is never shown.
    // Pin moved 26 Dec 2026: no bar or tick for clarity, and "Not part of the score." moves to its section (the PO).
    // Pin moved 26 Dec 2026: no link on the heading, and clarity at the main score's size, lighter (the art director).
    expect(html).toContain('<p class="clar-head">Clarity score</p><div class="big lite num">65.8<small> / 100</small></div>');
    expect(html).not.toContain('<i style="width:65.8%">');
    expect(html).toContain('<p class="scored med">Industry median 60.0</p></div>');
    const sums = html.slice(html.indexOf('<section class="sec" id="clarity">'), html.indexOf("About this reading"));
    expect(sums).toContain("Not part of the score.");
    for (const row of [["Reading grade", "13.0", "50"], ["Sentence length", "20.0 words", "75"], ["Length", "25.2 min", "70"], ["Headings", "4.0 per 1,000 words", "67"], ["Defined terms", "3", "100"]])
      expect(sums).toContain(`<td>${row[0]}</td><td class="num">${row[1]}</td><td class="num">${row[2]}</td>`);
    // Pin moved 26 Dec 2026: "Not part of the score." moved here from the score panel (the PO).
    expect(sums).toContain("The reading grade counts twice. Defined terms count half. The others count once each. Not part of the score. It only orders documents with equal scores.");
  });

  it("is measured once from the text we hold when a reading has no measures yet", async () => {
    current.behind = { body: "## Terms\nYou may use the service. We may close an account.\n## Ending\nYou can leave at any time." };
    const html = await open({ ...reading("ct1", "terms", "consumer"), clarity: 12, clarity_measures: null });
    current.behind = null;
    expect(html).toContain('id="clarity"');
    expect(html).not.toContain('<b class="num">12</b>');
  });

  it("is left out when we hold no text", async () => {
    const html = await open({ ...reading("ct1", "terms", "consumer"), clarity: 12, clarity_measures: null });
    expect(html).not.toContain("Clarity score");
    expect(html).not.toContain('id="clarity"');
  });
});

describe("a link someone else added", () => {
  // The public key no longer sees it: the page reads it with the server key, for this one page.
  const failed = { ...reading("ct1", "terms", "consumer"), status: "failed", error: "We found too little text on that page.", created_by: "tester", paste_count: 0 };

  it("still shows that it failed, never who added it, and no paste box", async () => {
    current.behind = failed;
    const html = await open(null, { id: "other", isAdmin: false });
    current.behind = null;
    expect(html).toContain("We couldn&#x27;t read this page.");
    expect(html).not.toContain("tester");
    expect(html).not.toContain("<textarea");
  });

  it("offers an admin to paste it by hand, even when its site refused our reader (22 Dec 2026)", async () => {
    const admin = { id: "admin", isAdmin: true };
    current.behind = failed;
    const thin = await open(null, admin);
    current.behind = { ...failed, error: "The site refused our reader.", site_refused: true };
    const refused = await open(null, admin);
    current.behind = null;
    // Moved 23 Dec 2026: the paste box itself, here, with how the text was got, and no detour through /admin.
    for (const html of [thin, refused]) {
      expect(html).toContain('id="paste"');
      expect(html).toContain('<input type="hidden" name="url" value="');
      expect(html).toContain('name="how"');
      expect(html).toContain('<input type="hidden" name="back" value="/d/');
      expect(html).not.toContain("Paste the text by hand instead");
    }
    expect(refused).toContain("We couldn&#x27;t read this page.");
    current.behind = { ...failed, error: "This site reserves its text from machine reading.", site_refused: true };
    const reserved = await open(null, admin);
    current.behind = null;
    expect(reserved).not.toContain('id="paste"');
  });

  it("shows an admin what went wrong beside the paste box (23 Dec 2026)", async () => {
    current.behind = { ...failed, error: "The site refused our reader.", site_refused: true };
    const html = await open(null, { id: "admin", isAdmin: true }, "short");
    current.behind = null;
    expect(html).toContain('<p class="problem" role="alert">Paste at least 200 words.</p>');
  });

  it("links to the page itself, to open and copy from (23 Dec 2026)", async () => {
    current.behind = { ...failed, error: "The site refused our reader.", site_refused: true };
    const html = await open(null);
    current.behind = null;
    expect(html).toMatch(/<a href="https:\/\/[^"]+" target="_blank" rel="noopener nofollow">https:\/\//);
  });

  it("still shows the reading under way", async () => {
    current.behind = { ...failed, status: "reading", error: null };
    const html = await open(null);
    current.behind = null;
    expect(html).toContain("Reading the small print");
  });

  it("offers the person who added the link a way to minimise the screen, and nobody else (30 Dec 2026)", async () => {
    const { CARRY_ON } = await import("@/lib/copy");
    const tester = { id: "tester", isAdmin: false };
    current.behind = { ...failed, status: "reading", error: null };
    try {
      const theirs = await open(null, tester);
      expect(theirs).not.toContain("bottom of the screen");
      expect(theirs).toContain(`<a class="btn" href="/">${CARRY_ON.button}</a>`);
      expect(await open(null, { id: "someone", isAdmin: false })).not.toContain(CARRY_ON.button);
      expect(await open(null)).not.toContain(CARRY_ON.button);
    } finally {
      current.behind = null;
    }
    // A failed link has nothing running, so no way out is offered.
    expect(await open(failed, tester)).not.toContain(CARRY_ON.button);
  });

  it("is not found when there is no such link", async () => {
    await expect(open(null)).rejects.toThrow();
  });
});

describe("a link to a document we hold already (21 Dec 2026)", () => {
  it("opens the reading we hold, with nothing of its own", async () => {
    current.behind = { id: "r1", slug: "first-doc", url: "https://www.shop.test/terms/", status: "failed", error: null, industry: null, awaiting_check: false, created_by: null, paste_count: 0, site_refused: false, same_as: "d1" };
    try {
      const went = await open(null).then(() => "rendered", (e: { digest?: string }) => e.digest ?? String(e));
      expect(went).toMatch(/^NEXT_REDIRECT;[a-z]+;\/d\/first-doc;/);
    } finally {
      current.behind = null;
    }
  });
});

describe("whether we checked the reading (21 Dec 2026)", () => {
  // Pins moved, 28 Dec 2026: the banner is back, so no reading carries its own AI line. The facts at the foot say
  // whether we checked it, never who, and the model line stays off public pages.
  it("says so in the facts at the foot only, never who checked", async () => {
    const plain = (await open(reading("ck1", "terms", "consumer"))).replace(/&#x27;/g, "'");
    expect(plain).not.toContain("Made by AI");
    expect(plain).toContain("<dt>Checked by us</dt><dd>No</dd>");
    expect(plain).not.toContain("Read by");
    const checked = (await open({ ...reading("ck2", "terms", "consumer"), checked_at: "2026-12-21T13:00:00Z" })).replace(/&#x27;/g, "'");
    expect(checked).toContain("<dt>Checked by us</dt><dd>21 December 2026</dd>");
  });

  it("gives the document's own date the British way in the facts too", async () => {
    const html = await open({ ...reading("ck3", "terms", "consumer"), own_date: "November 12, 2026" });
    expect(html).toContain("<dt>Document dated</dt><dd>12 November 2026</dd>");
  });
});

describe("a reading that finishes while its page is opening (21 Dec 2026)", () => {
  it("opens the page again, never shows not found", async () => {
    current.behind = { ...reading("rc1", "terms", "consumer"), status: "done", same_as: null, created_by: null, paste_count: 0, site_refused: false, error: null };
    try {
      const went = await open({ ...reading("rc1", "terms", "consumer"), status: "reading" }).then(() => "rendered", (e: { digest?: string }) => e.digest ?? String(e));
      expect(went).toMatch(/^NEXT_REDIRECT;[a-z]+;\/d\/x;/);
    } finally {
      current.behind = null;
    }
  });
});

describe("a company's documents held as not main ones (21 Dec 2026)", () => {
  it("are listed under its main document, linked, never ranked", async () => {
    const { SUB_DOCS } = await import("@/lib/copy");
    subs.push({ slug: "ct1-dev", title: "Developer Terms", doc_type: "terms" });
    try {
      const html = await render(reading("ct1", "terms", "consumer"));
      expect(html).toContain(`<h2>${SUB_DOCS.heading("Sample ct1")}</h2><p class="small">${SUB_DOCS.intro}</p>`);
      expect(html).toContain('<a href="/d/ct1-dev">Developer Terms</a>');
    } finally {
      subs.length = 0;
    }
    expect(await render(reading("ct1", "terms", "consumer"))).not.toContain("Other documents from");
  });
});

describe("the not-published notice for pasted text (28 Dec 2026)", () => {
  it("says how the reading was made, what happens next, and thanks only its adder", async () => {
    const { AFTER_LINK } = await import("@/lib/copy");
    const n = AFTER_LINK.notPublished;
    expect([...n.pasted].join(" ")).toBe("This reading was made from pasted text. Before we publish it, we'll check that text against the company's own page. There's no fixed time for this.");
    expect([...n.own].join(" ")).toBe("Until then, you'll find it in your account. Thank you for adding it.");
    // Two sentences run over 10 words by the PO's choice (28 Dec 2026), as he may sign.
    const longer = new Set<string>([n.pasted[1], n.link[0]]);
    for (const line of [n.heading, ...n.pasted, ...n.link, ...n.own]) if (!longer.has(line)) expect(line.split(/\s+/).length).toBeLessThanOrEqual(10);
  });
});
