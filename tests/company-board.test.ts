import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { companyBoard, companyPlaceOf, heldKeys, mixedCompanies, type BoardDoc } from "@/lib/companies";
import { COMPANY_BOARD, companyPlace, LIST_AI, METHOD_COMPANIES } from "@/lib/copy";

// Made up companies and readings only.
const state = vi.hoisted(() => ({
  list: [] as Record<string, unknown>[], // what the public key sees
  all: [] as Record<string, unknown>[], // what the server key sees
  checks: [] as { company: string; docs: string[] }[],
  broken: false,
}));
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: (props: Record<string, unknown>) => {
    const { href, children, className } = props as { href: string; children: never; className?: string };
    return createElement("a", { href, className, "aria-current": props["aria-current"] as "true" | undefined }, children);
  },
}));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/supabase/server", () => {
  // Any chain of calls, read with await. The public key reads the public list; the server key reads everything.
  const chain = (data: () => unknown[] | null): unknown =>
    new Proxy(() => {}, {
      get: (_t, prop) =>
        prop === "then"
          ? (ok: (v: unknown) => void) => ok(state.broken && data() !== state.list ? { data: null, error: new Error("down") } : { data: data(), error: null })
          : () => chain(data),
    });
  return {
    visitorClient: async () => ({ from: () => chain(() => state.list) }),
    serverClient: () => ({ from: (t: string) => chain(() => (t === "board_checks" ? state.checks : t === "documents" ? state.all : [])) }),
    getViewer: async () => null,
  };
});
const { default: Home } = await import("@/app/page");
const home = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));

const pts = (label: string) => Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label }));
const row = (id: string, company: string, label: string, more: Record<string, unknown> = {}) => ({
  id,
  slug: id,
  company,
  title: "Terms",
  doc_type: "terms",
  service_kind: "consumer",
  industry: "Samples",
  read_at: "2026-12-10T00:00:00Z",
  effective_on: null,
  parent: null,
  board_parent: null,
  kind: "main",
  status: "done",
  awaiting_check: false,
  points: pts(label),
  ...more,
});

beforeEach(() => Object.assign(state, { list: [], all: [], checks: [], broken: false }));

const doc = (id: string, company: string, value: number, more: Partial<BoardDoc> = {}): BoardDoc => ({
  id,
  slug: id,
  company,
  title: "Terms",
  doc_type: "terms",
  service_kind: null,
  kind: "main",
  score: { value, ranked: true },
  clarity: null,
  ...more,
});

describe("the company board", () => {
  it("averages each set, then the sets, so each product and region counts once", () => {
    const board = companyBoard(
      [
        doc("fb-t", "Facebook", 48, { board_parent: "Meta" }),
        doc("fb-p", "Facebook", 20, { board_parent: "Meta", doc_type: "privacy" }),
        doc("ig", "Instagram", 40, { board_parent: "Meta" }),
        doc("bw", "Bitwarden", 51.4),
      ],
      "consumer",
    );
    expect(board.map((r) => [r.rank, r.company, r.score.value])).toEqual([
      [1, "Bitwarden", 51.4],
      [2, "Meta", 37],
    ]);
    const meta = board[1];
    expect(meta.sets.map((s) => [s.product, s.score, s.only])).toEqual([
      ["Instagram", 40, "terms"],
      ["Facebook", 34, null],
    ]);
    expect([meta.low, meta.high, meta.brands]).toEqual([34, 40, ["Facebook", "Instagram"]]);
    // A company whose only product is itself shows no brands line.
    expect(board[0].brands).toEqual([]);
    // Its own name is never one of its brands, beside other products either.
    const own = companyBoard([doc("m", "Meta", 50, { board_parent: "Meta" }), doc("f", "Facebook", 40, { board_parent: "Meta" })], "consumer");
    expect(own[0].brands).toEqual(["Facebook"]);
  });

  it("groups a product under a company only when a person set it, never the reader", () => {
    // The reader's parent is in "parent" only; board_parent stays empty until a person sets it.
    const board = companyBoard([doc("yt", "YouTube", 10, { board_parent: null }), doc("g", "Google", 30, { board_parent: "Google" })], "consumer");
    expect(board.map((r) => r.company).sort()).toEqual(["Google", "YouTube"]);
  });

  it("makes a regional version a set of its own, counted in the average", () => {
    const board = companyBoard([doc("fb", "Facebook", 48, { board_parent: "Meta" }), doc("fb-in", "Facebook", 10, { board_parent: "Meta", applies_to: "India" })], "consumer");
    expect(board[0].score.value).toBe(29);
    expect(board[0].sets.map((s) => [s.region, s.score])).toEqual([
      [null, 48],
      ["India", 10],
    ]);
  });

  it("counts main documents in force and ranked only, and says how many main ones are not counted", () => {
    const board = companyBoard(
      [doc("a", "Alpha", 40), doc("a-add", "Alpha", 0, { kind: "add_on" }), doc("a-few", "Alpha", 5, { doc_type: "privacy", score: { value: 5, ranked: false } })],
      "consumer",
    );
    expect(board[0].score.value).toBe(40);
    expect(board[0].notCounted).toBe(1);
    expect(companyBoard([doc("z", "Zed", 5, { score: { value: 5, ranked: false } })], "consumer")).toEqual([]);
  });

  it("keeps consumers and businesses apart, and leaves out a company held for a look", () => {
    const docs = [doc("a", "Alpha", 40), doc("b", "Beta", 30, { service_kind: "business" })];
    expect(companyBoard(docs, "consumer").map((r) => r.company)).toEqual(["Alpha"]);
    expect(companyBoard(docs, "business").map((r) => r.company)).toEqual(["Beta"]);
    expect(companyBoard(docs, "consumer", new Set(["alpha"]))).toEqual([]);
  });

  it("shares a place on equal averages, and finds a document's company and place", () => {
    const board = companyBoard([doc("a", "Alpha", 40), doc("b", "Beta", 40), doc("c", "Gamma", 10)], "consumer");
    expect(board.map((r) => [r.rank, r.shared])).toEqual([
      [1, true],
      [1, true],
      [3, false],
    ]);
    expect(companyPlaceOf(board, "c")).toEqual({ name: "Gamma", rank: 3, shared: false, of: 3 });
    expect(companyPlaceOf(board, "nope")).toBeNull();
    expect(companyPlace("Gamma", "3rd", 3)).toBe("Gamma: 3rd of 3 companies.");
  });
});

describe("a company with Gambling or Adult documents beside ordinary ones", () => {
  const docs = [
    { id: "x1", company: "Exchange", industry: "Finance", kind: "main" },
    { id: "x2", company: "Exchange Rips", board_parent: "Exchange", industry: "Gambling", kind: "main" },
    { id: "s1", company: "Shop", industry: "Shopping", kind: "main" },
    { id: "h1", company: "Held Co", industry: "Held", kind: "main" },
  ];

  it("waits for a person's look, which covers the ordinary documents it saw", () => {
    expect(mixedCompanies(docs, []).map((m) => [m.key, m.looked])).toEqual([["exchange", false]]);
    expect(heldKeys(mixedCompanies(docs, []))).toEqual(new Set(["exchange"]));
    expect(mixedCompanies(docs, [{ company: "exchange", docs: ["x1"] }])[0].looked).toBe(true);
    // One more ordinary document, and the company waits for a new look.
    const more = [...docs, { id: "x3", company: "Exchange", industry: "Finance", kind: "main" }];
    expect(mixedCompanies(more, [{ company: "exchange", docs: ["x1"] }])[0].looked).toBe(false);
  });

  it("records the look with the server key, worked out again on the server, after the admin guard", () => {
    const src = readFileSync("app/actions.ts", "utf8");
    const action = src.slice(src.indexOf("export async function lookedAtCompany"));
    expect(action).toContain('if (!viewer?.isAdmin) redirect("/");');
    expect(action).toContain("(await loadMixed(db)).find((m) => m.key === key)");
    expect(action).toContain("checked_by: viewer.id");
  });
});

describe("a person confirming the reader's parent", () => {
  it("keeps its quote, so a product joins its company with the words that support it", () => {
    const src = readFileSync("app/actions.ts", "utf8");
    const facts = src.slice(src.indexOf("export async function setFacts"));
    expect(facts).toContain('.select("region_suggested, region_quote, parent, parent_by, parent_suggested, parent_quote, parent_kind")');
    expect(facts).toContain('const confirmed = !!change.parent && held?.parent_by === "reader" && !!held.parent && same(change.parent, held.parent);');
    expect(facts).toContain("|| confirmed;");
    expect(facts).toContain('parent_by: "person"');
  });
});

describe("the company board on the home page", () => {
  const publicRows = () => [
    row("fb", "Facebook", "C", { board_parent: "Meta" }),
    row("ig", "Instagram", "N", { board_parent: "Meta" }),
    row("bw", "Bitwarden", "C"),
    row("ex", "Exchange", "N"),
  ];
  const serverRows = () => [...publicRows(), row("ex-g", "Exchange Rips", "C", { board_parent: "Exchange", industry: "Gambling" })];

  const board = (html: string) => html.slice(html.indexOf(`<caption class="sr">${COMPANY_BOARD.caption}`), html.indexOf("</table>", html.indexOf(COMPANY_BOARD.caption)));

  // Pin moved 1 Jan 2027 (the PO's layout pass): no switch, no lede, no row line, no "Documents we read", no one-kind
  // marker, and no document's own place in the open row. Each document is a row in the company's columns.
  it("leads with companies under the AI line, each document a row in the same columns", async () => {
    state.list = publicRows();
    state.all = serverRows();
    state.checks = [{ company: "exchange", docs: ["ex"] }];
    const html = await home();
    const t = board(html);
    expect(html.indexOf(LIST_AI)).toBeGreaterThan(-1);
    expect(html.indexOf(LIST_AI)).toBeLessThan(html.indexOf(COMPANY_BOARD.caption));
    expect(html).not.toContain(`href="/?by=documents"`);
    expect(html).not.toContain("Each product and region counts once");
    // One short line says what the number is, in the footnote under the board beside "How we score" (the PO, 1 Jan
    // 2027), not above it.
    const note = COMPANY_BOARD.note.replace("'", "&#x27;");
    expect(html).not.toContain(`<a href="/method#companies">${note}</a>`);
    expect(html).toMatch(new RegExp(`<p class="small">${note} (<!-- -->)?A higher score means the document promises you more\\. (<!-- -->)?<a href="/method#companies">`));
    expect(html.indexOf(note)).toBeGreaterThan(html.indexOf("</table>"));
    // Directly under the board's rows, in the leaderboard section, before the next section, and never behind a toggle.
    expect(html.indexOf(note)).toBeLessThan(html.indexOf('id="industries"'));
    const foot = html.slice(html.indexOf("</table>"), html.indexOf(note));
    expect(foot).not.toMatch(/<section|<details|hidden/);
    expect(t).toContain("Facebook, Instagram");
    for (const gone of ["1 set.", "Average of", "Documents we read", "Terms only", "Privacy policy only", " consumer terms of service.", " consumer privacy policies."]) expect(t, gone).not.toContain(gone);
    // Each document has its own row, with its own score and clarity, and its own eight points behind it.
    for (const id of ["fb", "ig", "bw", "ex"]) {
      expect(t, id).toContain(`id="doc-${id}"`);
      expect(t, id).toContain(`id="det-${id}"`);
    }
    // A product named for another company keeps its name; the company's own name is never said twice.
    expect(t).toContain(">Facebook</button>");
    // The PO, 1 Jan 2027: the heading says Leaderboard, and a document row shows its score without a bar.
    expect(html).toContain(`<h2>${COMPANY_BOARD.heading}<span>`);
    expect(COMPANY_BOARD.heading).toBe("Leaderboard");
    const docRow = t.slice(t.indexOf('id="doc-fb"'), t.indexOf("</tr>", t.indexOf('id="doc-fb"')));
    expect(docRow).not.toContain('class="bar"');
    expect(docRow).toContain('<span class="vh">');
    expect(t.split(">Bitwarden</button>").length - 1).toBe(1);
    // A company row holds both kinds, so the leaderboard has no kind switch (the industry section keeps its own).
    expect(html.slice(html.indexOf('id="leaderboard"'), html.indexOf('id="industries"'))).not.toContain(">Privacy policies</a>");
  });

  it("flags a company whose every document applies to a place, and no other", async () => {
    state.list = [row("fb", "Facebook", "C", { board_parent: "Meta" }), row("fb-in", "Facebook", "N", { board_parent: "Meta", applies_to: "India" }), row("rv", "Revolut", "C", { applies_to: "Singapore" })];
    state.all = state.list;
    const t = board(await home());
    const companyRow = (name: string) => t.slice(t.lastIndexOf("<tr", t.indexOf(`>${name}</button>`)), t.indexOf("</tr>", t.indexOf(`>${name}</button>`)));
    expect(companyRow("Revolut")).toContain("Singapore");
    expect(companyRow("Meta")).not.toContain("India");
  });

  it("gives a regional version its own row", async () => {
    state.list = [row("fb", "Facebook", "C", { board_parent: "Meta" }), row("fb-in", "Facebook", "N", { board_parent: "Meta", applies_to: "India" }), row("rv", "Revolut", "C", { applies_to: "Singapore" })];
    state.all = state.list;
    const t = board(await home());
    expect(t).toContain('id="doc-fb"');
    expect(t).toContain('id="doc-fb-in"');
  });

  it("shows the median of the companies from 5 companies, as a table's is from 5 documents", async () => {
    const five = ["A", "B", "C", "D", "E"].map((n) => row(n.toLowerCase(), `Co ${n}`, "C"));
    state.list = five;
    state.all = five;
    const html = await home();
    // Five companies with the same marks: the median is their one score.
    const score = board(html).match(/<b class="num" aria-hidden="true">(\d+\.\d)<\/b>/)![1];
    expect(html).toContain(COMPANY_BOARD.summary(Number(score), 5));
    expect(html).toContain('class="board companies"');
    // A company's number is read once, from hidden words that stay when the bar is hidden on a phone.
    expect(board(html)).toContain('<b class="num" aria-hidden="true">');
    expect(board(html)).toContain('<span class="vh">Protection score');
    expect(board(html)).toContain('<div class="bar" aria-hidden="true">');
    // The open document's tint beats the general hover rule, so a tapped row on a phone shows as open.
    expect(readFileSync("app/globals.css", "utf8")).toContain(".board tbody tr.co-doc.open td { background: var(--track); }");
    // The companies' median marks company rows only: a document row has no median mark.
    const docRow = board(html).slice(board(html).indexOf('class="co-doc"'));
    expect(docRow.slice(0, docRow.indexOf("</tr>"))).not.toContain("<u ");
    expect(readFileSync("app/globals.css", "utf8")).toContain(".board tr.co-doc td.sc::after { display: none; }");
    state.list = five.slice(0, 4);
    state.all = state.list;
    const fewer = await home();
    expect(fewer).toContain(COMPANY_BOARD.count(4));
    expect(fewer).toContain('class="board nomed companies"');
  });

  it("holds a mixed company back until a person has looked, with no trace of why", async () => {
    state.list = publicRows();
    state.all = serverRows();
    const html = await home();
    expect(board(html)).not.toContain(">Exchange</button>");
    expect(html).not.toContain("Exchange Rips");
    expect(html).toContain(COMPANY_BOARD.count(2));
  });

  it("shows the documents board when asked, or when the looks cannot be read", async () => {
    state.list = publicRows();
    state.all = serverRows();
    expect(await home({ by: "documents" })).not.toContain(COMPANY_BOARD.caption);
    state.broken = true;
    expect(await home()).not.toContain(COMPANY_BOARD.caption);
  });
});

describe("the words for the company board", () => {
  it("say nothing about a company, and use no ranking words", () => {
    const words = [...Object.values(COMPANY_BOARD).filter((v) => typeof v === "string"), ...METHOD_COMPANIES.lines].join(" ");
    expect(words).not.toMatch(/\b(best|worst|top|bottom|safe|trust|bad)\b/i);
    expect(COMPANY_BOARD.summary(27.46, 87)).toBe("Median 27.5 across 87 companies.");
  });

  // Pin moved 1 Jan 2027: the PO signed them.
  it("are signed by the PO, the method page's included", () => {
    const copy = readFileSync("lib/copy.ts", "utf8");
    for (const name of ["export const COMPANY_BOARD", "export const companyPlace", "export const ADMIN_BOARD_CHECK", "export const METHOD_COMPANIES"]) {
      const before = copy.slice(0, copy.indexOf(name)).split("\n").slice(-3).join("\n");
      expect(before, name).toContain("Signed by the PO, 1 Jan 2027");
    }
  });

  it("hide the sort arrow on a phone, so the score and clarity headers sit on one line (the PO, 1 Jan 2027)", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const phone = css.slice(css.indexOf("small links get a finger-sized target"));
    const block = phone.slice(0, phone.indexOf("\n}\n"));
    expect(block).toContain("@media (max-width: 640px)");
    expect(block).toContain(".board th .sort span { display: none; }");
    expect(block).not.toContain("white-space: normal");
  });

  it("keep a company's place off the share card, which carries the document's own place", () => {
    for (const f of ["lib/share.ts", "app/d/[slug]/opengraph-image.tsx"]) {
      let src = "";
      try {
        src = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      expect(src).not.toContain("companyPlace");
    }
  });
});
