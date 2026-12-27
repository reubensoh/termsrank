import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Made-up companies and readings only.
const sub = {
  slug: "sample-dev-terms",
  company: "Sample",
  title: "Developer Terms",
  url: "https://sample.test/developer-terms",
  doc_type: "terms",
  service_kind: "consumer",
  status: "done",
  industry: "Held",
  held_from: "Productivity",
  kind: "add_on",
  kind_by: "reader",
  awaiting_check: false,
  site_refused: false,
  same_as: null,
  read_at: "2026-12-21T00:00:00Z",
  own_date: "1 December 2026",
  word_count: 1200,
  model: "test-model",
  prompt_version: "test",
  checked_at: null,
  points: [
    { n: 1, label: "R", finding: "It says it may train AI on your content.", quotes: [{ text: "We may use your content to train models.", section: "4" }] },
    { n: 2, label: "X", finding: "It does not say.", quotes: [] },
    { n: 6, label: "CC", finding: "It says you keep your content, with limits.", quotes: [{ text: "You keep your content.", section: "6" }] },
  ],
};

const state = { held: null as Record<string, unknown> | null, sub: null as Record<string, unknown> | null, viewer: null as { id: string; isAdmin: boolean } | null };
vi.mock("@/app/actions", () => ({ pasteOwn: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/app/_ui/live", () => ({ Live: () => null }));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.held }) }) }) }) }),
  visitorClient: async () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }),
}));
vi.mock("@/lib/sub-shown", async (real) => {
  const actual = await real<typeof import("@/lib/sub-shown")>();
  return { ...actual, shownSub: async () => state.sub, mainOf: async () => "sample-terms", subDocumentsOf: async () => [] };
});

const { isShownSub } = await import("@/lib/sub-shown");
const { default: Page } = await import("@/app/d/[slug]/page");
const { SUB_DOCS } = await import("@/lib/copy");

const render = async () => renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: sub.slug }), searchParams: Promise.resolve({}) } as never));

describe("documents held as not main ones (21 Dec 2026)", () => {
  it("are shown only when the system held them, finished, and nothing else hides them", () => {
    expect(isShownSub(sub, false)).toBe(true);
    expect(isShownSub({ ...sub, status: "reading" }, false)).toBe(false);
    expect(isShownSub({ ...sub, held_from: null }, false)).toBe(false); // a hold a person set
    expect(isShownSub({ ...sub, kind_by: "person" }, false)).toBe(false);
    expect(isShownSub({ ...sub, kind: "main" }, false)).toBe(false);
    expect(isShownSub({ ...sub, industry: "Productivity" }, false)).toBe(false);
    expect(isShownSub({ ...sub, awaiting_check: true }, false)).toBe(false);
    expect(isShownSub({ ...sub, site_refused: true }, false)).toBe(true); // a pasted copy, published (22 Dec 2026)
    expect(isShownSub({ ...sub, same_as: "x" }, false)).toBe(false);
    expect(isShownSub({ ...sub, held_from: "Held" }, false)).toBe(false);
  });

  it("show Gambling and Adult ones only to people signed in", () => {
    expect(isShownSub({ ...sub, held_from: "Gambling" }, false)).toBe(false);
    expect(isShownSub({ ...sub, held_from: "Gambling" }, true)).toBe(true);
    expect(isShownSub({ ...sub, held_from: "Adult" }, false)).toBe(false);
  });

  it("show their findings and quotes, with no score, place, median, marks or Not found rows", async () => {
    state.held = { ...sub };
    state.sub = { ...sub };
    const html = await render();
    expect(html).toContain(`${SUB_DOCS.line[0]} ${SUB_DOCS.line[1]}`);
    expect(html).toContain("We may use your content to train models.");
    expect(html).toContain("You keep your content.");
    expect(html).toContain("See it in the document");
    expect(html).toContain('href="/d/sample-terms"');
    expect(html).not.toContain("It does not say.");
    expect(html).not.toMatch(/\/ 100|Median|of \d+ in|Scored on|<svg|class="band"|class="strip"|Not found|class="share"/);
  });

  it("stay behind the held line when they are not shown", async () => {
    state.held = { ...sub, held_from: null };
    state.sub = null;
    expect(await render()).toContain("This looks like a government or public sector document."); // signed 27 Dec 2026
  });

  // The PO, 27 Dec 2026: no refund for a reading we hide. The person who added it sees it, live for them alone.
  it("show their reading to the person who added them, with why it is held, and to nobody else", async () => {
    state.sub = null;
    state.held = { ...sub, kind_by: "person", created_by: "p1" };
    state.viewer = { id: "p1", isAdmin: false };
    const own = await render();
    // One boxed paragraph where the score would sit, then a rule before the reading (the PO, 27 Dec 2026).
    expect(own).toContain(
      '<div class="held-box"><p>It seems this document isn&#x27;t Sample&#x27;s main terms or privacy policy. We cannot score this document alone and neither can this reading appear on the leaderboard. Thank you for contributing. You can still access this reading anytime in Your account.</p>',
    );
    expect(own).toContain('href="/d/sample-terms">Read Sample&#x27;s main terms.</a>');
    expect(own).toContain('<hr class="reading-rule"/>');
    expect(own).not.toContain("We do not rank this document.");
    expect(own).toContain("You keep your content.");
    expect(own).not.toMatch(/\/ 100|Median|class="band"/);

    state.viewer = { id: "p2", isAdmin: false };
    const other = await render();
    expect(other).toContain("This looks like extra terms, not the main ones.");
    expect(other).toContain('href="/d/sample-terms">Read Sample&#x27;s main terms.</a>');
    expect(other).not.toContain("You keep your content.");
    expect(other).not.toContain("held-box");

    state.viewer = null;
    expect(await render()).not.toContain("You keep your content.");
  });

  it("tell the person who added a public sector document that we look at these first", async () => {
    state.sub = null;
    state.held = { ...sub, held_from: null, created_by: "p1" };
    state.viewer = { id: "p1", isAdmin: false };
    const own = await render();
    expect(own).toContain(
      "Thank you for adding this. It looks like a government or public sector document. We look at these before they go on the leaderboard. Until then, you can open it from Your account.",
    );
    expect(own).toContain("You keep your content.");
    state.viewer = null;
  });

  it("keep Gambling and Adult behind the 18 or over tick, even for the person who added them", async () => {
    state.sub = null;
    state.held = { ...sub, kind_by: "person", held_from: "Gambling", created_by: "p1" };
    state.viewer = { id: "p1", isAdmin: false };
    const own = await render();
    expect(own).not.toContain("You keep your content.");
    expect(own).toContain("Your account");
    state.viewer = null;
  });

  it("use short words", () => {
    for (const line of [SUB_DOCS.heading("Sample"), SUB_DOCS.intro, ...SUB_DOCS.line, SUB_DOCS.points]) expect(line.split(/\s+/).length).toBeLessThanOrEqual(10);
  });
});
