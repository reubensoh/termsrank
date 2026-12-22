import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PARENT_FLAGS, REGION_FLAGS } from "@/lib/region";
import { ADMIN_CHECK, ADMIN_COMPARE, ADMIN_HELD_KIND, ADMIN_RECENT, ADMIN_REPEAT, PASTE_HOW, ADMIN_CATCH_UP, ADMIN_CONFIRM, ADMIN_LIST, ADMIN_SUGGESTED, READING_NOW, RECOURSE_MARKER, ALLOWANCE_LEFT } from "@/lib/copy";

// Made up documents only.
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); }, useRouter: () => ({ replace: () => {} }) }));
vi.mock("@/app/actions", () => ({ catchUp: vi.fn(), readMany: vi.fn(), readPasted: vi.fn(), removeDoc: vi.fn(), setIndustry: vi.fn(), showAnyway: vi.fn(), markChecked: vi.fn(), removeCheck: vi.fn(), setFacts: vi.fn(), publishDoc: vi.fn(), comparePasted: vi.fn(), readAgain: vi.fn(), setAllowance: vi.fn() }));
const result = vi.hoisted(() => ({ error: null as null | { message: string } }));
const docs = [
  { id: "a", slug: "a", company: "Shop A", url: "https://a.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: true }] },
  { id: "b", slug: "b", company: "Shop B", url: "https://b.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: false }] },
  { id: "c", slug: "c", company: "Shop C", url: "https://c.test/terms", status: "done", error: null, industry: "Shopping", points: [{ n: 7, raised_by_rule: true }] },
];
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => ({ id: "admin", isAdmin: true }),
  // The admin list is read with the server key: the public key cannot read a link's error or tries.
  serverClient: () => ({
    rpc: async () => ({ data: [{ email: "tester@shop.test", free_readings: 10, used: 4 }], error: null }),
    from: (table: string) =>
      table === "document_texts"
        ? // We hold the text of a and b, not c.
          { select: () => ({ in: async () => ({ data: [{ document_id: "a" }, { document_id: "b" }] }) }) }
        : { select: () => ({ order: async () => (result.error ? { data: null, error: result.error } : { data: docs, error: null }) }) },
  }),
}));
const { default: Admin } = await import("@/app/admin/page");

describe("the admin page", () => {
  it("says a document is being read, and offers no second reading of it while it is (21 Dec 2026)", async () => {
    docs.push({ id: "d", slug: "d", company: "Shop D", url: "https://d.test/terms", status: "done", error: null, industry: "Shopping", points: [], reading_started_at: new Date().toISOString() } as never);
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    docs.pop();
    expect(html.split(`<b>${READING_NOW}</b>`)).toHaveLength(2);
    expect(html.split("Read again</button>")).toHaveLength(4);
  });

  it("counts the point 7 labels the recourse rule set, and marks each one", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain(`<li>${RECOURSE_MARKER}: <b>2</b></li>`);
    expect(html.split(`<span class="note">${RECOURSE_MARKER}</span>`)).toHaveLength(3);
  });

  it("gives each document two separate links, and each detail its own label", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain('<a target="_blank" href="/d/a">Our reading</a><span aria-hidden="true">·</span><a target="_blank" href="/admin/text/a">Text we read</a>');
    expect(html).toContain('<a class="url" href="https://a.test/terms" title="https://a.test/terms" target="_blank" rel="noopener noreferrer">https://a.test/terms</a>');
    expect(html).toContain('<label for="industry-a">Industry</label>');
    expect(html).toContain('<label for="effective-a">In force from</label>');
    expect(html).not.toContain(">Set</button>");
  });

  it("says what reading again and removing will do before either is sent", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain(">Read again</button>");
    expect(html).toContain(">Remove</button>");
    expect(ADMIN_CONFIRM.remove("Shop A")).toContain("This cannot be undone.");
    expect(ADMIN_CONFIRM.readAgain("Shop A")).toContain("which we pay for");
    const page = (await import("node:fs")).readFileSync("app/admin/page.tsx", "utf8");
    expect(page).toContain("question={ADMIN_CONFIRM.readAgain(d.company)}");
    expect(page).toContain("question={ADMIN_CONFIRM.remove(d.company)}");
    const button = (await import("node:fs")).readFileSync("app/_ui/confirm-button.tsx", "utf8");
    expect(button).toContain("if (!window.confirm(question)) e.preventDefault();");
  });

  it("shows the 12 documents added most recently, with a link to all of them by name (21 Dec 2026)", async () => {
    // Twenty more, newest first, as the database sends them.
    const extra = Array.from({ length: 20 }, (_, i) => ({ id: `x${i}`, slug: `x${i}`, company: `Extra ${String(20 - i).padStart(2, "0")}`, url: `https://x${i}.test/terms`, status: "done", error: null, industry: "Shopping", points: [] }));
    docs.unshift(...extra);
    try {
      const section = (html: string) => html.slice(html.indexOf('id="documents"'));
      const names = (html: string) => [...section(html).matchAll(/>(Extra \d\d|Shop B)</g)].map((m) => m[1]);
      const recent = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
      expect(names(recent)).toEqual(["Extra 20", "Extra 19", "Extra 18", "Extra 17", "Extra 16", "Extra 15", "Extra 14", "Extra 13", "Extra 12", "Extra 11", "Extra 10", "Extra 09"]);
      expect(section(recent)).toContain(ADMIN_LIST.others(21));
      expect(section(recent)).toContain(ADMIN_RECENT.line(12));
      expect(section(recent)).toContain(`<a href="/admin?all=1#documents">${ADMIN_RECENT.all(21)}</a>`);
      const every = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({ all: "1" }) } as never));
      expect(names(every)).toHaveLength(21);
      expect(names(every).slice(0, 2)).toEqual(["Extra 01", "Extra 02"]);
      expect(section(every)).toContain(`<a href="/admin#documents">${ADMIN_RECENT.back}</a>`);
      expect(section(every)).not.toContain(ADMIN_RECENT.line(12));
      // A search finds among all of them, not only the recent ones.
      const found = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({ q: "extra 01" }) } as never));
      expect(names(found)).toEqual(["Extra 01"]);
    } finally {
      docs.splice(0, extra.length);
    }
  });

  it("asks how a pasted text was got, with no choice made for the admin (21 Dec 2026)", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    const form = html.slice(html.indexOf('id="paste"'), html.indexOf("</form>", html.indexOf('id="paste"')));
    expect(form).toContain(`<label class="paste-how">${PASTE_HOW.label}<select name="how" required="">`);
    expect(form).toContain(`<option value="" disabled="" selected="">${PASTE_HOW.choose}</option>`);
    for (const [v, words] of Object.entries(PASTE_HOW.ways)) expect(form).toContain(`<option value="${v}">${words}</option>`);
    const missing = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({ problem: "how" }) } as never));
    expect(missing).toContain(PASTE_HOW.missing);
  });

  it("says why the system held a sub-document, with its quote and a way to show it, and lists every such hold (21 Dec 2026)", async () => {
    docs.unshift(
      { id: "s", slug: "s", company: "Shop S", url: "https://s.test/aup", status: "done", error: null, industry: "Held", doc_type: "terms", points: [], kind: "rules", kind_quote: "Acceptable Use Policy", kind_by: "reader", kind_checked_at: "2026-12-21T12:00:00Z", kind_version: "kind-1", held_from: "Games" } as never,
      { id: "t", slug: "t", company: "Shop T", url: "https://t.test/dev", status: "done", error: null, industry: "Games", doc_type: "terms", points: [], kind: "extra_agreement", kind_quote: "Developer Agreement", kind_by: "person", kind_checked_at: "2026-12-21T12:00:00Z", kind_version: "kind-1", held_from: null } as never,
    );
    try {
      const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
      const row = html.slice(html.indexOf("https://s.test/aup") - 2000, html.indexOf("https://s.test/aup") + 2000);
      expect(row).toContain(`${ADMIN_HELD_KIND.kinds.rules}<q>Acceptable Use Policy</q>`);
      expect(row).toContain(`>${ADMIN_HELD_KIND.show}</button>`);
      // Shown by a person: no note, no button on its row, but still on the record.
      const other = html.slice(html.indexOf("https://t.test/dev"), html.indexOf("https://t.test/dev") + 2000);
      expect(other).not.toContain(ADMIN_HELD_KIND.show);
      const list = html.slice(html.indexOf('id="held-kinds"'), html.indexOf('id="documents"'));
      expect(list).toContain(ADMIN_HELD_KIND.list(2));
      expect(list).toContain(`${ADMIN_HELD_KIND.kinds.extra_agreement} ${ADMIN_HELD_KIND.shown}`);
      expect(list).toContain("kind-1");
      // Each opens its reading and its text, and one still held can be shown from the list.
      expect(list).toContain('href="/d/s"');
      expect(list).toContain('href="/admin/text/t"');
      expect(list.match(new RegExp(`>${ADMIN_HELD_KIND.show}</button>`, "g"))).toHaveLength(1);
      // Never under Needs you: a hold needs no one.
      expect(html.slice(0, html.indexOf('id="held-kinds"'))).not.toContain("https://s.test/aup");
    } finally {
      docs.splice(0, 2);
    }
  });

  it("asks a person to attest before marking a reading checked, and shows a check with a way to take it back (21 Dec 2026)", async () => {
    docs.unshift(
      { id: "u", slug: "u", company: "Shop U", url: "https://u.test/terms", status: "done", error: null, industry: "Games", doc_type: "terms", points: [], checked_at: null } as never,
      { id: "v", slug: "v", company: "Shop V", url: "https://v.test/terms", status: "done", error: null, industry: "Games", doc_type: "terms", points: [], checked_at: "2026-12-21T12:00:00Z", checked_by_name: "Sam Sample" } as never,
    );
    try {
      const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
      const u = html.slice(html.indexOf("https://u.test/terms"), html.indexOf("https://u.test/terms") + 3000);
      expect(u).toContain(`<label class="attest"><input type="checkbox" required="" name="attest" value="yes"/><span>${ADMIN_CHECK.attest}</span></label>`);
      // Folded away until someone opens it to say they checked.
      expect(u).toContain(`<details class="admin-check"><summary>${ADMIN_CHECK.mark}</summary>`);
      expect(u).toContain(`<button type="submit" class="btn">${ADMIN_CHECK.mark}</button>`);
      const v = html.slice(html.indexOf("https://v.test/terms"), html.indexOf("https://v.test/terms") + 3000);
      expect(v).toContain(`${ADMIN_CHECK.done("21 Dec 2026")} ${ADMIN_CHECK.by("Sam Sample")}`);
      expect(v).toContain(`>${ADMIN_CHECK.remove}</button>`);
      expect(v.slice(0, v.indexOf(ADMIN_CHECK.remove))).not.toContain(ADMIN_CHECK.mark);
    } finally {
      docs.splice(0, 2);
    }
  });

  it("never lists a site that refused our reader under Needs you: it needs no one (21 Dec 2026)", async () => {
    docs.unshift({ id: "rf", slug: "rf", company: "refuser.test", url: "https://refuser.test/terms", status: "failed", error: "The site refused our reader.", industry: null, points: [], site_refused: true } as never);
    try {
      const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
      expect(html.slice(0, html.indexOf('id="documents"'))).not.toContain("https://refuser.test/terms");
      expect(html.slice(html.indexOf('id="documents"'))).toContain("https://refuser.test/terms");
    } finally {
      docs.splice(0, 1);
    }
  });

  it("never lists a failed link under Needs you, only a published document whose fresh reading failed (22 Dec 2026)", async () => {
    docs.unshift(
      { id: "fl", slug: "fl", company: "fail.test", url: "https://fail.test/terms", status: "failed", error: "We found too little text on that page.", industry: null, points: [] } as never,
      { id: "pf", slug: "pf", company: "Pub", url: "https://pub.test/terms", status: "done", error: "The page did not answer in time.", industry: "Shopping", points: [] } as never,
    );
    try {
      const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
      const needs = html.slice(0, html.indexOf('id="documents"'));
      expect(needs).not.toContain("https://fail.test/terms");
      expect(needs).toContain("https://pub.test/terms");
      expect(html.slice(html.indexOf('id="documents"'))).toContain("https://fail.test/terms");
    } finally {
      docs.splice(0, 2);
    }
  });

  it("lists a link to a document we hold as a repeat, never as a failed reading that needs someone (21 Dec 2026)", async () => {
    docs.unshift({ id: "r", slug: "r", company: "shop-b.test", url: "https://www.b.test/terms/", status: "failed", error: null, industry: null, points: [], same_as: "b" } as never);
    try {
      const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
      const needs = html.slice(0, html.indexOf('id="documents"'));
      expect(needs).not.toContain("https://www.b.test/terms/");
      const row = html.slice(html.indexOf("https://www.b.test/terms/") - 2000, html.indexOf("https://www.b.test/terms/") + 2000);
      expect(row).toContain(`<span class="st">${ADMIN_REPEAT.state}</span>`);
      expect(row).toContain(`<span class="note">${ADMIN_REPEAT.note("Shop B")}</span>`);
      expect(row).not.toContain("Paste the text by hand instead");
    } finally {
      docs.splice(0, 1);
    }
  });

  // Pin moved, 22 Dec 2026: the PO asked to see what each person has left, not only their number.
  it("lists the people given their own number of free readings, with what each has left", async () => {
    const html = renderToStaticMarkup(await Admin({ searchParams: Promise.resolve({}) } as never));
    expect(html).toContain(`<li>tester@shop.test: ${ALLOWANCE_LEFT(6, 10)}</li>`);
    expect(ALLOWANCE_LEFT(6, 10)).toBe("6 of 10 left");
  });

  it("stops, rather than show an empty list, when the query fails", async () => {
    result.error = { message: "column points.raised_by_rule does not exist" };
    await expect(Admin({ searchParams: Promise.resolve({}) } as never)).rejects.toThrow("raised_by_rule");
    result.error = null;
  });
});

describe("the admin page's words", () => {
  const open = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Admin({ searchParams: Promise.resolve(params) } as never));

  it("say what went wrong in plain words, never a bare code", async () => {
    expect(await open({ problem: "no-account" })).toContain("No account has that email. They must sign up first.");
    expect(await open({ problem: "something-new" })).toContain("Something went wrong. Try again.");
    expect(await open({ problem: "busy" })).not.toContain("Problem:");
  });

  it("shows what the free readings form sent back beside that form, where the page lands (22 Dec 2026)", async () => {
    for (const [problem, words] of [["no-account", "No account has that email. They must sign up first."], ["allowance", "That number was not saved. Use 0 to 1000."], ["allowance-save", "That was not saved. Try again."]]) {
      const html = await open({ problem });
      const at = html.indexOf('id="allowances"');
      expect(html.indexOf(words)).toBeGreaterThan(at);
      expect(html.split(words)).toHaveLength(2);
    }
  });

  it("hold the batch buttons back while a batch runs, and say so", async () => {
    const html = await open({ queued: "6" });
    expect(html).toContain("6 started. Each one updates in the list below when it is done.");
    expect(html).toContain("These are reading now. You can start more in two minutes.");
    expect(html).not.toContain(">Read them<");
    expect(await open()).toContain(">Read them<");
  });

  it("offers one button to bring documents up to date, and names those it cannot (21 Dec 2026)", async () => {
    const html = await open();
    expect(html).toContain(`<h2>${ADMIN_CATCH_UP.heading(2)}</h2>`);
    expect(html).toContain(ADMIN_CATCH_UP.noText(1));
    expect(html).toContain(`>${ADMIN_CATCH_UP.button(2)}<`);
    expect(html).not.toContain("Readings to update");
    expect(html).not.toContain("Regions and parents to find");
  });

  it("name each document's state in words", async () => {
    expect(await open()).toContain(`<span>${ADMIN_LIST.heads.state}</span>`);
  });

  it("put the documents that need a person first, open, each with its reason (21 Dec 2026)", async () => {
    const html = await open();
    const [needs, rest] = html.split('id="documents"');
    expect(needs).toContain(`<h2>${ADMIN_LIST.needsYou(2)}</h2>`);
    expect(needs).toContain('<details id="doc-a" open="">');
    expect(needs).toContain(`<span class="why">${ADMIN_LIST.why.recourse}</span>`);
    expect(needs).not.toContain('id="doc-b"');
    // The rest are closed, one line each, and each document is listed once.
    expect(rest).toContain(`<h2>${ADMIN_LIST.others(1)}</h2>`);
    expect(rest).toContain('<details id="doc-b">');
    expect(html.split('id="doc-a"')).toHaveLength(2);
  });

  it("show the AI's quote under a region or parent to check (21 Dec 2026)", async () => {
    const e = { id: "e", slug: "e", company: "Shop E", url: "https://e.test/terms", status: "done", error: null, industry: "Shopping", points: [] };
    const parent = { parent_flag: "New parent company: Group E. Check it before it groups.", parent_quote: "Shop E is provided by Group E Ltd." };
    const region = { region_flag: "The quote may leave Testland out. Check the region.", region_quote: "These terms are for people outside Testland." };
    docs.push({ ...e, ...parent, ...region } as never);
    const html = await open();
    docs.pop();
    expect(html).toContain(`<span class="note">${parent.parent_flag}<q>${parent.parent_quote}</q></span>`);
    expect(html).toContain(`<span class="note">${region.region_flag}<q>${region.region_quote}</q></span>`);
  });

  it("fill in the AI's held suggestion, marked, leaning one way, to accept or reject in one click (21 Dec 2026)", async () => {
    const f = { id: "f", slug: "f", company: "Shop F", url: "https://f.test/terms", status: "done", error: null, industry: "Shopping", points: [] };
    const g = { ...f, id: "g", slug: "g", company: "Shop G", url: "https://g.test/terms" };
    docs.push({ ...f, parent_flag: PARENT_FLAGS.newName("Group F"), parent_suggested: "Group F", region_flag: REGION_FLAGS.differs("Testland", "Otherland"), region_suggested: "Testland" } as never);
    docs.push({ ...g, parent_flag: PARENT_FLAGS.otherRole("Rep G"), parent_suggested: "Rep G" } as never);
    const html = await open();
    docs.pop();
    docs.pop();
    expect(html).toContain('<input id="parent-f" placeholder="None" maxLength="80" class="suggested" name="parent" value="Group F"/>');
    expect(html).toContain('class="suggested" name="applies_to" value="Testland"/>');
    const accept = (look: string) => `<button class="${look}" aria-busy="false">${ADMIN_SUGGESTED.accept}</button>`;
    const reject = (look: string) => `<button class="${look}" aria-busy="false" value="1" name="reject">${ADMIN_SUGGESTED.reject}</button>`;
    // A new name leans to Accept, a quote naming another role to Reject: the way it leans is the main button.
    expect(html.split(`<span class="decide">${accept("btn small")}${reject("link")}</span>`)).toHaveLength(3);
    expect(html).toContain(`<span class="decide">${accept("link")}${reject("btn small")}</span>`);
    expect(html).toContain(`<span class="lean">${ADMIN_SUGGESTED.lean.accept}</span>`);
    expect(html).toContain(`<span class="lean">${ADMIN_SUGGESTED.lean.reject}</span>`);
    // A region the text names no place for leans to empty: its Save is the main button, with its line.
    docs.push({ ...g, id: "h", slug: "h", company: "Shop H", url: "https://h.test/terms", parent_flag: null, parent_suggested: null, region_flag: REGION_FLAGS.addressOnly("Testland") } as never);
    const empty = await open();
    docs.pop();
    expect(empty).toContain(`<span class="lean">${ADMIN_SUGGESTED.lean.empty}</span>`);
    expect(empty).toMatch(/name="applies_to" value=""\/><button class="btn small" aria-busy="false">Save<\/button>/);
    // A field with no suggestion keeps its plain Save.
    expect(html).toContain('<input id="parent-a" placeholder="None" maxLength="80" name="parent" value=""/><button class="link" aria-busy="false">Save</button>');
    expect((await import("node:fs")).readFileSync("supabase/migrations/20261221090000_suggestions.sql", "utf8")).toContain("raise exception 'a suggestion is open to the public'");
  });

  it("put documents being read first, and offer to paste a failed page's text by hand (22 Dec 2026)", async () => {
    const z = { id: "z", slug: "z", company: "zzz.test", url: "https://zzz.test/terms", status: "queued", error: null, industry: null, points: [] };
    const y = { id: "y", slug: "y", company: "yyy.test", url: "https://yyy.test/terms", status: "failed", error: "We found too little text on that page.", industry: null, points: [] };
    // A site that refused our reader may be pasted by hand too: the block is on our reader, not on people.
    const x = { ...y, id: "x", slug: "x", company: "xxx.test", url: "https://xxx.test/terms", error: "The site refused our reader.", site_refused: true };
    docs.push(z as never, y as never, x as never);
    const html = await open();
    docs.pop();
    docs.pop();
    docs.pop();
    const rest = html.split('id="documents"')[1];
    expect(rest.indexOf('id="doc-z"')).toBeLessThan(rest.indexOf('id="doc-b"'));
    expect(html).toContain('<a href="/admin?url=https%3A%2F%2Fyyy.test%2Fterms#paste">Paste the text by hand instead</a>');
    expect(html).toContain('<a href="/admin?url=https%3A%2F%2Fxxx.test%2Fterms#paste">Paste the text by hand instead</a>');
  });

  // Pin moved, 22 Dec 2026: a pasted reading is no longer published by eye. The admin pastes the page again, the two
  // are compared, and it publishes at once if they agree. A site nobody has published keeps its Publish button.
  it("offer the compare box, not Publish, for a pasted reading of a site that refused our reader (22 Dec 2026)", async () => {
    const w = { id: "w", slug: "w", company: "www.test", url: "https://www.test/terms", status: "done", error: null, industry: "Shopping", points: [], awaiting_check: true, paste_count: 1, read_at: "2026-12-21T03:00:00Z", site_refused: true };
    docs.push(w as never);
    const html = await open();
    docs.pop();
    const row = html.slice(html.indexOf('id="doc-w"'));
    const own = row.slice(0, row.indexOf("Read again"));
    expect(own).toContain(ADMIN_COMPARE.note);
    expect(own).toContain(`aria-label="${ADMIN_COMPARE.label.replace("'", "&#x27;")}"`);
    expect(own).toContain(ADMIN_COMPARE.button);
    expect(own).not.toContain(">Publish<");
  });

  it("show a failed comparison beside its document, opened, and a passed one at the top (22 Dec 2026)", async () => {
    const w = { id: "w", slug: "w", company: "www.test", url: "https://www.test/terms", status: "done", error: null, industry: "Shopping", points: [], awaiting_check: true, paste_count: 1, read_at: "2026-12-21T03:00:00Z", site_refused: true };
    docs.push(w as never);
    const failed = await open({ compared: "0", f: "30", n: "41", qf: "1", qn: "2", pid: "w" });
    const passed = await open({ compared: "1", f: "41", n: "41", qf: "2", qn: "2" });
    docs.pop();
    const words = ADMIN_COMPARE.failed(30, 41, 39, 1, 2).join(" ");
    expect(failed.indexOf(words)).toBeGreaterThan(failed.indexOf('id="doc-w"'));
    expect(failed).toContain('<details id="doc-w" open="">');
    expect(passed).toContain(ADMIN_COMPARE.passed(41, 41, 2, 2).join(" "));
  });

  it("never list a held pasted reading under Needs you, though it keeps its compare box (22 Dec 2026)", async () => {
    const w = { id: "w", slug: "w", company: "www.test", url: "https://www.test/terms", status: "done", error: null, industry: "Held", points: [], awaiting_check: true, paste_count: 1, read_at: "2026-12-21T03:00:00Z", site_refused: false };
    docs.push(w as never);
    const html = await open();
    docs.pop();
    expect(html).toContain('<details id="doc-w">');
    expect(html).not.toContain('<details id="doc-w" open="">');
    expect(html.slice(html.indexOf('id="doc-w"')).split("Read again")[0]).toContain(ADMIN_COMPARE.button);
  });

  it("offer Publish, with no compare box, for a site nobody has published", async () => {
    const w = { id: "w", slug: "w", company: "www.test", url: "https://www.test/terms", status: "done", error: null, industry: "Shopping", points: [], awaiting_check: true, paste_count: 0, read_at: "2026-12-21T03:00:00Z", site_refused: false };
    docs.push(w as never);
    const html = await open();
    docs.pop();
    const own = html.slice(html.indexOf('id="doc-w"')).split("Read again")[0];
    expect(own).toContain(">Publish<");
    expect(own).not.toContain(ADMIN_COMPARE.button);
  });

  it("find a document by its company or address", async () => {
    const html = await open({ q: "b.test" });
    expect(html).toContain('<details id="doc-b">');
    expect(html).not.toContain('id="doc-a"');
    expect(html).toContain(`<h2>${ADMIN_LIST.needsYou(0)}</h2>`);
    expect(html).toContain(ADMIN_LIST.showAll);
    expect(await open({ q: "nothing here" })).toContain(ADMIN_LIST.none);
  });
});
