import { readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OVER_18, SIGN_IN_TO_SEE } from "@/lib/copy";
import { ADMIN_INDUSTRIES, HIDDEN_INDUSTRIES, INDUSTRIES, isHidden, isSignedInOnly, PERSON_ONLY, showable, SIGNED_IN_INDUSTRIES } from "@/lib/industries";
import { shareOf } from "@/lib/share";

// The newest migration that makes the public guard: the rule the database runs once every migration has run.
const newestRuleFile = () =>
  readdirSync("supabase/migrations")
    .filter((f) => readFileSync(`supabase/migrations/${f}`, "utf8").includes('create policy "anyone can see documents outside the guard"'))
    .sort()
    .at(-1)!;
const newestRule = () => readFileSync(`supabase/migrations/${newestRuleFile()}`, "utf8");

// Made up companies and readings only. No real document, no fetched text.
class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}
class NotFound extends Error {}

const state = vi.hoisted(() => ({
  viewer: null as null | { id: string; isAdmin: boolean; over18?: boolean },
  visible: null as null | Record<string, unknown>, // what the visitor's key returns for the page
  behind: null as null | { industry: string }, // what the server key sees
  list: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
  notFound: () => {
    throw new NotFound();
  },
}));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "Mozilla/5.0 (test reader)" }) }));
vi.mock("@/app/_ui/live", () => ({ Live: () => null }));
vi.mock("@/app/_ui/open-all", () => ({ OpenAll: () => null }));
vi.mock("@/lib/supabase/server", () => {
  const chain = (rows: () => unknown) => ({
    select: () => ({
      eq: () => ({ maybeSingle: async () => ({ data: rows() }), eq: () => ({ order: async () => ({ data: state.list }) }) }),
    }),
    update: (v: Record<string, unknown>) => ({
      eq: async () => {
        state.updates.push(v);
        return { error: null };
      },
    }),
  });
  return {
    getViewer: async () => state.viewer,
    visitorClient: async () => ({ from: () => chain(() => state.visible) }),
    serverClient: () => ({ from: () => chain(() => state.behind) }),
  };
});

const { loadLeague } = await import("@/lib/league");
const { default: Page } = await import("@/app/d/[slug]/page");
const { setIndustry } = await import("@/app/actions");

const pts = (label: string) => Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label, finding: "It says this.", quotes: [] }));
const doc = (company: string, label: string, industry: string | null) => ({
  id: company,
  slug: company.toLowerCase(),
  company,
  title: "Terms",
  url: "https://example.com/terms",
  status: "done",
  doc_type: "terms",
  service_kind: "consumer",
  industry,
  read_at: "2026-12-10T00:00:00Z",
  own_date: null,
  word_count: 1000,
  model: "test-model",
  prompt_version: "test",
  clarity: null,
  other_docs: [],
  points: pts(label),
});

beforeEach(() => {
  state.viewer = null;
  state.visible = null;
  state.behind = null;
  state.list = [];
  state.updates = [];
});

describe("the hidden industries", () => {
  it("are Held alone, whatever the case or spacing", () => {
    expect(HIDDEN_INDUSTRIES).toEqual(["Held"]);
    for (const i of ["Held", " held ", "HELD", "Held\n", "\tHeld"]) expect(isHidden(i)).toBe(true);
    for (const i of ["Gambling", "Government", "Finance", "Other", null, undefined, ""]) expect(isHidden(i)).toBe(false);
  });

  it("let the reader choose Gambling, never Government or Held, and let an admin set any", () => {
    expect(INDUSTRIES).toContain("Gambling");
    expect(PERSON_ONLY).toEqual(["Government", "Held"]);
    for (const i of PERSON_ONLY) {
      expect(INDUSTRIES).not.toContain(i);
      expect(ADMIN_INDUSTRIES).toContain(i);
    }
    expect(ADMIN_INDUSTRIES).toContain("Gambling");
  });

  it("are read from the newest migration that makes the rule", () => {
    expect(newestRuleFile() >= "20261222120000_over_18.sql").toBe(true);
  });

  it("match the newest database rule word for word, which replaces the earlier rule", () => {
    const sql = newestRule();
    const lists = [...sql.matchAll(/not in \(([^)]*)\)/g)].map((m) => m[1].split(",").map((s) => s.trim().replace(/'/g, "")));
    expect(lists[0]).toEqual(HIDDEN_INDUSTRIES.map((i) => i.toLowerCase()));
    expect(lists[1]).toEqual(SIGNED_IN_INDUSTRIES.map((i) => i.toLowerCase()));
    // Gambling and Adult show only to someone who ticked 18 or over (the PO, 22 Dec 2026). A session alone is not enough.
    expect(sql.replace(/\s+/g, " ")).toContain(
      `not in (${SIGNED_IN_INDUSTRIES.map((i) => `'${i.toLowerCase()}'`).join(", ")}) or exists (select 1 from public.over_18 o where o.user_id = auth.uid()) )`,
    );
    expect(sql).not.toContain("auth.uid() is not null");
    expect(sql).toContain("and (status = 'done' or created_by = auth.uid())");
    expect(sql).toContain("and (not awaiting_check or created_by = auth.uid())");
    // Spaces of any kind are dropped before the names are compared, as isHidden does.
    expect(sql).toContain("regexp_replace(lower(industry), '\\s', '', 'g')");
    expect(sql).toMatch(/exists \(select 1 from public\.admins a where a\.user_id = auth\.uid\(\)\)/);
    expect(sql).toContain('drop policy if exists "anyone can see documents outside the guard" on public.documents;');
    expect(sql.trim().startsWith("--")).toBe(true);
    expect(sql).toMatch(/begin;[\s\S]*commit;/);
  });

  it("leave the list before anything is counted", () => {
    const list = [doc("A", "C", "Finance"), doc("B", "C", "Held"), doc("C", "C", null), doc("D", "C", "Gambling")];
    expect(showable(list).map((d) => d.company)).toEqual(["A", "C"]);
    expect(showable(list, true).map((d) => d.company)).toEqual(["A", "C", "D"]);
  });

  it("show Gambling to signed-in people only, however it is spelt", () => {
    expect(SIGNED_IN_INDUSTRIES).toEqual(["Gambling", "Adult"]);
    for (const i of ["Gambling", " gambling ", "GAMB LING", "Adult", " adult "]) expect(isSignedInOnly(i)).toBe(true);
    for (const i of ["Government", "Entertainment", null]) expect(isSignedInOnly(i)).toBe(false);
  });

  it("never draw a share card for a Gambling reading", () => {
    const d = { slug: "c", company: "Casino", title: "Terms", status: "done", industry: "Gambling", awaiting_check: false, doc_type: "terms", read_at: "2026-12-01T00:00:00Z", effective_on: null, points: [] };
    expect(shareOf(d)).toBeNull();
    expect(shareOf({ ...d, industry: "Finance" })).not.toBeNull();
    expect(shareOf({ ...d, industry: "Adult" })).toBeNull();
  });

  it("leave an Adult reading out of a signed-out list, and keep it for a signed-in one", () => {
    const list = [doc("A", "C", "Finance"), doc("X", "C", "Adult")];
    expect(showable(list).map((d) => d.company)).toEqual(["A"]);
    expect(showable(list, true).map((d) => d.company)).toEqual(["A", "X"]);
  });
});

describe("the tables", () => {
  it("leave Gambling out for a signed-out visitor, places and median included", async () => {
    state.viewer = null;
    state.list = [doc("Casino", "C", "Gambling"), doc("Council", "CC", "Government"), doc("Pending", "C", "Held"), ...["One", "Two", "Three"].map((c, i) => doc(c, ["N", "N", "R"][i], "Finance"))];
    const { docs, leagues } = await loadLeague();
    expect(docs.map((d) => d.company)).toEqual(["Council", "One", "Two", "Three"]);
    expect(leagues["consumer-terms"].rows.map((r) => r.company)).not.toContain("Casino");
  });

  it("leave Gambling out for a signed-in person who has not ticked 18 or over", async () => {
    state.viewer = { id: "someone", isAdmin: false, over18: false };
    state.list = [doc("Casino", "C", "Gambling"), ...["One", "Two", "Three"].map((c, i) => doc(c, ["N", "N", "R"][i], "Finance"))];
    const { docs } = await loadLeague();
    state.viewer = null;
    expect(docs.map((d) => d.company)).toEqual(["One", "Two", "Three"]);
  });

  it("place Gambling and Government like any other for someone who ticked 18 or over, and never a Held document", async () => {
    state.viewer = { id: "someone", isAdmin: false, over18: true };
    state.list = [doc("Casino", "C", "Gambling"), doc("Council", "CC", "Government"), doc("Pending", "C", "Held"), ...["One", "Two", "Three"].map((c, i) => doc(c, ["N", "N", "R"][i], "Finance"))];
    const { docs, leagues } = await loadLeague();
    state.viewer = null;
    expect(docs.map((d) => d.company)).toEqual(["Casino", "Council", "One", "Two", "Three"]);
    const terms = leagues["consumer-terms"];
    expect(terms.rows[0]).toMatchObject({ company: "Casino", rank: 1 });
    expect(terms.rows).toHaveLength(5);
    expect(terms.median).toBe(35); // 100, 75, 35, 35, 0: No promise either way earns 35 (event-8)
  });
});

describe("a hidden document's page", () => {
  const render = async () => renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: "pending" }), searchParams: Promise.resolve({}) } as never));

  it("shows the public one line and nothing of the document, when the database hides the row", async () => {
    state.behind = { industry: "Held" };
    const html = await render();
    // Reworded with a reason, signed 27 Dec 2026: held by a person or as a public body's document.
    expect(html).toContain("This looks like a government or public sector document.");
    expect(html).not.toContain("Pending");
  });

  it("shows the public the same line, even before the database rule is in place", async () => {
    state.visible = doc("Pending", "C", "Held");
    const html = await render();
    expect(html).toContain("This looks like extra terms, not the main ones.");
    expect(html).not.toContain("Pending");
    expect(html).not.toContain("It says this.");
  });

  it("asks a signed-out visitor to sign in for a Gambling reading, and shows nothing of it", async () => {
    state.behind = { industry: "Gambling" };
    let html = await render();
    expect(html).toContain(SIGN_IN_TO_SEE);
    expect(html).toContain('href="/sign-in"');
    expect(html).not.toContain("Pending");
    // The same, even before the database rule is in place.
    state.behind = null;
    state.visible = doc("Pending", "C", "Gambling");
    html = await render();
    expect(html).toContain(SIGN_IN_TO_SEE);
    expect(html).not.toContain("It says this.");
  });

  it("opens a Gambling reading for someone who ticked 18 or over", async () => {
    state.viewer = { id: "someone", isAdmin: false, over18: true };
    state.visible = doc("Pending", "C", "Gambling");
    const html = await render();
    expect(html).not.toContain(SIGN_IN_TO_SEE);
    expect(html).toContain("Pending");
  });

  it("points a signed-in person who has not ticked 18 or over to the tick, and shows nothing of it", async () => {
    state.viewer = { id: "someone", isAdmin: false, over18: false };
    state.behind = { industry: "Gambling" };
    let html = await render();
    expect(html).toContain(`${OVER_18.gate[0]}<a href="/account#see">${OVER_18.gate[1]}</a>${OVER_18.gate[2]}`);
    expect(html).not.toContain(SIGN_IN_TO_SEE);
    expect(html).not.toContain("Pending");
    // The same, even before the database rule is in place.
    state.behind = null;
    state.visible = doc("Pending", "C", "Adult");
    html = await render();
    expect(html).toContain('href="/account#see"');
    expect(html).not.toContain("It says this.");
  });

  it("is not found when there is no such document", async () => {
    await expect(render()).rejects.toBeInstanceOf(NotFound);
  });

  it("opens for an admin, marked as hidden, with no place", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.visible = doc("Pending", "C", "Held");
    const html = await render();
    expect(html).toContain("Hidden from the public: Held.");
    expect(html).toContain("Pending");
    expect(html).not.toMatch(/\d+(st|nd|rd|th) of \d+ in/);
  });
});

describe("the admin industry tag", () => {
  const form = (industry: string) => {
    const f = new FormData();
    f.set("id", "doc-1");
    f.set("industry", industry);
    return f;
  };

  it("sends anyone but an admin away, and changes nothing", async () => {
    state.viewer = { id: "someone", isAdmin: false };
    await expect(setIndustry(form("Government"))).rejects.toMatchObject({ to: "/" });
    expect(state.updates).toEqual([]);
  });

  it("refuses a name outside the list", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    // 31 Dec 2026: back to the document's own row, where the problem shows (pin moved).
    await expect(setIndustry(form("Casinos"))).rejects.toMatchObject({ to: "/admin?problem=industry&pid=doc-1&in=industry#doc-doc-1" });
    expect(state.updates).toEqual([]);
  });

  it("lets a person set Government, Held or Gambling", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    await expect(setIndustry(form("Government"))).rejects.toMatchObject({ to: "/admin" });
    await expect(setIndustry(form("Gambling"))).rejects.toMatchObject({ to: "/admin" });
    // 28 Dec 2026: a person's choice is recorded, so no reading moves it. 31 Dec 2026: with who and when (pin moved).
    expect(state.updates).toEqual([
      expect.objectContaining({ industry: "Government", industry_by: "person" }),
      expect.objectContaining({ industry: "Gambling", industry_by: "person" }),
    ]);
  });

  // The PO, 31 Dec 2026: every move records who and when, and moving out of Gambling or Adult needs a reason.
  const withReason = (industry: string, reason: string) => {
    const f = form(industry);
    f.set("reason", reason);
    return f;
  };

  it("records who and when on every move, and clears a waiting suggestion", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.behind = { industry: "Finance" };
    await expect(setIndustry(form("Shopping"))).rejects.toMatchObject({ to: "/admin" });
    expect(state.updates[0]).toMatchObject({ industry: "Shopping", industry_by: "person", industry_set_by: "admin", industry_reason: null, industry_suggested: null });
    expect(new Date(state.updates[0].industry_set_at as string).getTime()).not.toBeNaN();
  });

  it.each(["Gambling", "Adult"])("will not move a document out of %s without a reason", async (from) => {
    state.viewer = { id: "admin", isAdmin: true };
    state.behind = { industry: from };
    // 31 Dec 2026: back to the document's own row, where the problem shows (pin moved).
    await expect(setIndustry(withReason("Finance", "   "))).rejects.toMatchObject({ to: "/admin?problem=reason&pid=doc-1&in=industry#doc-doc-1" });
    expect(state.updates).toEqual([]);
  });

  it("moves it out with a reason, and keeps the reason", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.behind = { industry: "Gambling" };
    await expect(setIndustry(withReason("Other", "  General terms;  names fantasy products, sets no rules. "))).rejects.toMatchObject({ to: "/admin" });
    expect(state.updates[0]).toMatchObject({ industry: "Other", industry_set_by: "admin", industry_reason: "General terms; names fantasy products, sets no rules." });
  });

  it("needs no reason to move between Gambling and Adult, or into Held", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.behind = { industry: "Gambling" };
    await expect(setIndustry(form("Adult"))).rejects.toMatchObject({ to: "/admin" });
    await expect(setIndustry(form("Held"))).rejects.toMatchObject({ to: "/admin" });
    expect(state.updates.map((u) => u.industry)).toEqual(["Adult", "Held"]);
  });

  it("keeps a reason to one line of 140 characters", async () => {
    state.viewer = { id: "admin", isAdmin: true };
    state.behind = { industry: "Adult" };
    await expect(setIndustry(withReason("Other", "x".repeat(300)))).rejects.toMatchObject({ to: "/admin" });
    expect((state.updates[0].industry_reason as string).length).toBe(140);
  });
});

describe("signed-out visitors can run the documents rule (22 Dec 2026)", () => {
  // The rule reads every table it names as the visitor. A table the public key cannot select makes every
  // document query fail for signed-out visitors, and the site shows no readings.
  it("grants select on each table the newest documents rule reads to anon", () => {
    const all = readdirSync("supabase/migrations").sort().map((f) => readFileSync(`supabase/migrations/${f}`, "utf8")).join("\n");
    const rule = newestRule().split('create policy "anyone can see documents outside the guard"')[1].split(");")[0];
    const tables = [...rule.matchAll(/from public\.(\w+)/g)].map((m) => m[1]).filter((t) => t !== "documents");
    expect(tables).toEqual(expect.arrayContaining(["admins", "over_18"]));
    for (const t of tables.filter((t) => t !== "admins")) {
      expect(all).toMatch(new RegExp(`grant select on public\\.${t} to anon`));
    }
  });
});

// The PO, 31 Dec 2026: the reason box sat squeezed where Save goes, and a missing reason showed at the top of the
// page, so Save looked as if it did nothing. The reason now has a labelled row of its own, and a problem shows on the
// document's own row.
describe("the industry form in /admin", () => {
  it("gives the reason a labelled row of its own, after Save", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync("app/admin/page.tsx", "utf8");
    const form = page.slice(page.indexOf("<form action={setIndustry}>"), page.indexOf("<form action={setFacts}>"));
    expect(form.indexOf('label="Save"')).toBeGreaterThan(-1);
    expect(form.indexOf('label="Save"')).toBeLessThan(form.indexOf('name="reason"'));
    expect(form).toContain("<label htmlFor={`reason-${d.id}`}>{ADMIN_INDUSTRY.reason}</label>");
    expect(form).toContain('id={`reason-${d.id}`}');
    expect(form).toMatch(/industryProblem && \(\s*<span className="problem span" role="alert">/);
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".facts-form form > .span { grid-column: 2 / -1; justify-self: stretch; }");
    expect(css).toContain(".facts-form form > button { justify-self: end; }");
  });
});
