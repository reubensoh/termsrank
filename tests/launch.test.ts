import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as copy from "@/lib/copy";
import { isoDate, isUpcoming, longDate, tidyDate } from "@/lib/dates";
import { LEGAL_FACTS, legalReady, privacyNotice, termsOfUse } from "@/lib/legal";
import { parentTable } from "@/lib/parents";

// Made up companies and readings only.
const state = vi.hoisted(() => ({ list: [] as Record<string, unknown>[], filters: [] as unknown[][], links: [] as Record<string, unknown>[] }));
// The search box uses the router; these tests render the page outside Next, so it is faked.
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: (props: Record<string, unknown>) => {
    state.links.push(props);
    const { href, children, className } = props as { href: string; children: never; className?: string };
    return createElement("a", { href, className, "aria-current": props["aria-current"] as "true" | undefined }, children);
  },
}));
vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/supabase/server", () => {
  const q: Record<string, unknown> = {
    select: () => q,
    eq: (...a: unknown[]) => {
      state.filters.push(a);
      return q;
    },
    order: async () => ({ data: state.list }),
  };
  return { visitorClient: async () => ({ from: () => q }), getViewer: async () => null };
});
const { loadLeague } = await import("@/lib/league");
const { default: Home } = await import("@/app/page");
const home = async (params: Record<string, string> = {}) => renderToStaticMarkup(await Home({ searchParams: Promise.resolve(params) } as never));

const row = (company: string, label: string, more: Record<string, unknown> = {}) => ({
  id: company,
  slug: company.toLowerCase().replace(/ /g, "-"),
  company,
  title: "Terms",
  doc_type: "terms",
  service_kind: "consumer",
  industry: "Samples",
  read_at: "2026-12-10T00:00:00Z",
  effective_on: null,
  parent: null,
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label })),
  ...more,
});

beforeEach(() => Object.assign(state, { list: [], filters: [], links: [] }));

describe("a document's own date", () => {
  it("is shown in one form, however the document writes it", () => {
    for (const s of ["May 30, 2025", "Effective: May 30, 2025", "Effective as of May 30, 2025", "30 May, 2025", "30th May 2025", "May 30 , 2025", "Effective May 30, 2025."]) expect(tidyDate(s), s).toBe("30 May 2025");
    expect(tidyDate("June 09, 2026")).toBe("9 June 2026");
  });

  it("stays as written when it is not exactly one clear date", () => {
    for (const s of ["last updated 02.03.2026 and effective 02.04.2026", "May 2025", "February 30, 2025", "Updated May 1, 2025, effective June 1, 2025"]) expect(tidyDate(s)).toBe(s);
  });
});

describe("the date a document takes effect", () => {
  it("is kept only when it is a real date", () => {
    expect(isoDate("2027-01-01")).toBe("2027-01-01");
    for (const s of [null, undefined, "", "January 1, 2027", "2027-13-01", "2027-02-30", "2027-1-1"]) expect(isoDate(s)).toBeNull();
    expect(longDate("2027-01-01")).toBe("1 January 2027");
  });

  it("makes a document upcoming until that day, and not on it", () => {
    const d = { effective_on: "2027-01-01" };
    expect(isUpcoming(d, "2026-12-31")).toBe(true);
    expect(isUpcoming(d, "2027-01-01")).toBe(false);
    expect(isUpcoming({ effective_on: null }, "2026-12-31")).toBe(false);
  });
});

describe("Coming soon", () => {
  it("holds documents not yet in force, soonest first, and keeps them out of every table", async () => {
    state.list = [row("Later", "C", { effective_on: "2999-02-01" }), row("Sooner", "C", { effective_on: "2999-01-01" }), row("Now", "N", { effective_on: "2020-01-01" })];
    const { docs, upcoming, leagues } = await loadLeague();
    expect(upcoming.map((d) => d.company)).toEqual(["Sooner", "Later"]);
    expect(docs.map((d) => d.company)).toEqual(["Now"]);
    expect(leagues["consumer-terms"].rows.map((d) => [d.company, d.rank])).toEqual([["Now", 1]]);
    const html = await home();
    expect(html).toContain("Coming soon");
    expect(html).toContain("From 1 January 2999");
    expect(html.slice(html.indexOf("<table"), html.indexOf("</table>"))).not.toContain("Sooner");
    expect(html).toContain('<span class="from">From 1 January 2999</span>');
    expect(html.indexOf("Coming soon")).toBeGreaterThan(html.indexOf("</table>"));
  });

  it("is not there when nothing is upcoming", async () => {
    state.list = [row("Now", "N")];
    expect(await home()).not.toContain("Coming soon");
  });

  it("never holds a Held document", async () => {
    state.list = [row("Council", "C", { effective_on: "2999-01-01", industry: "Held" })];
    expect((await loadLeague()).upcoming).toEqual([]);
  });
});

describe("a search", () => {
  it("shows a document's region beside its kind, and finds it by region (21 Dec 2026)", async () => {
    state.list = [row("Car Maker", "C", { applies_to: "Singapore" }), row("Other Firm", "N")];
    const html = await home();
    // Pin moved 24 Dec 2026: on the leaderboard the flag says the place, so the row's words do not (the PO). Every
    // other "Terms of service, " on the page still names its place.
    expect(html.match(/Terms of service, /g) ?? []).toHaveLength(html.match(/Terms of service, Singapore/g)?.length ?? 0);
    // The PO, 23 Dec 2026: the table row carries the flag and short code beside the name, on that row only.
    expect(html.match(/🇸🇬<\/span> SG/g)).toHaveLength(1);
    // The PO, 24 Dec 2026: the flag sits on the name's own line, so the row is no taller than the others.
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toMatch(/\.board td\.who \.rowb \{ display: inline;/);
    expect(html).toMatch(/<button type="button" class="rowb"[^>]*>Car Maker<\/button><span class="flags"/);
    // The PO, 24 Dec 2026: the flag says the place, so the row's line drops ", Singapore"; screen readers hear the name.
    const board = html.slice(html.indexOf('<table class="board'), html.indexOf("</table>", html.indexOf('<table class="board')));
    expect(board).not.toContain("Terms of service, Singapore");
    expect(board).toContain('<span class="sr">Singapore</span>');
    expect(board).not.toMatch(/<span class="flags" aria-hidden/);
    const found = await home({ q: "singapore" });
    expect(found).toContain("Car Maker");
    expect(found).not.toContain("Other Firm");
  });

  it("finds a document not yet in force, in its own row, and never says it is unread", async () => {
    state.list = [row("Future Shop", "C", { effective_on: "2999-01-01" }), row("Other Firm", "N")];
    const html = await home({ q: "future" });
    expect(html).toContain("Coming soon");
    expect(html).toContain("Future Shop");
    expect(html).not.toContain("read anything called");
    const none = await home({ q: "other" });
    expect(none).not.toContain("Coming soon");
    expect(none).toContain("Other Firm");
    expect(await home({ q: "nothing" })).toContain("Not read yet. New readings are switched off right now.");
  });
});

describe("the home page rows and filters", () => {
  it("shows up to twelve recent readings in one sideways row", async () => {
    state.list = Array.from({ length: 15 }, (_, i) => row(`Sample ${i}`, "N"));
    const html = await home();
    const recent = html.slice(html.indexOf('class="carousel"'), html.indexOf('class="switches"'));
    expect(recent.match(/<strong/g)).toHaveLength(12);
    expect(html).toContain('role="region" aria-label="Recently read"');
  });

  it("puts a slash between the two choices, hidden from screen readers", async () => {
    state.list = [row("Now", "N")];
    const html = await home();
    expect(html).toMatch(/For consumers<\/a><span class="slash" aria-hidden="true">\/<\/span><a href="\/\?for=business">For businesses/);
    expect(html).toMatch(/Terms of service<\/a><span class="slash" aria-hidden="true">\/<\/span><a href="\/\?kind=privacy">Privacy policies/);
  });

  it("keeps the reader's place on the page when a filter changes", async () => {
    state.list = [row("Now", "N")];
    await home();
    const filters = state.links.filter((l) => ["For consumers", "For businesses", "Terms of service", "Privacy policies"].includes(l.children as string));
    // Pin moved 26 Dec 2026: the industry section now stays with its switches when no industry has three documents
    // (the art director), so its switches are here too. Every one keeps the reader's place.
    // Pin moved 28 Dec 2026 (the site walkthrough): "For businesses" leaves the industry switch until one of its
    // industries has three ranked documents, so seven.
    expect(filters).toHaveLength(7);
    for (const l of filters.slice(0, 4)) expect(l).toMatchObject({ scroll: false, prefetch: true });
    for (const l of filters.slice(4)) expect(l).toMatchObject({ scroll: false });
  });

  it("asks the database for published readings only", async () => {
    await loadLeague();
    expect(state.filters).toContainEqual(["awaiting_check", false]);
  });
});

describe("the industry tables", () => {
  const fill = (n: number) => Array.from({ length: n * 3 }, (_, i) => row(`Firm ${i}`, "N", { industry: `Trade ${i % n}` }));
  const count = (html: string) => html.match(/class="mini"/g)?.length ?? 0;

  // The PO, 28 Dec 2026: six at a time on a wide screen, one at a time on a phone, the arrows under the tables. Every
  // table is drawn; CSS shows the six (class w) or the one (class n), so a phone never flashes six first.
  const wide = (html: string) => html.match(/<div class="w( n)?"><div class="mini"/g)?.length ?? 0;
  const narrow = (html: string) => html.match(/<div class="(w )?n"><div class="mini"/g)?.length ?? 0;

  it("come after Coming soon, six on a wide screen and one on a phone, with the arrows below", async () => {
    state.list = [...fill(8), row("Later", "C", { effective_on: "2999-01-01" })];
    const first = await home();
    expect(count(first)).toBe(8);
    expect(wide(first)).toBe(6);
    expect(narrow(first)).toBe(1);
    expect(first.indexOf("By industry")).toBeGreaterThan(first.indexOf("Coming soon"));
    const section = first.slice(first.indexOf('id="industries"'));
    expect(section.indexOf("pager-turn for-wide")).toBeGreaterThan(section.lastIndexOf('class="mini"'));
    expect(section.indexOf("pager-turn for-narrow")).toBeGreaterThan(section.lastIndexOf('class="mini"'));
    expect(section).toContain(`aria-label="${copy.NEXT_INDUSTRIES}"`);
    // At the start, back is greyed and not a button.
    expect(section).not.toContain(`aria-label="${copy.PREVIOUS_INDUSTRIES}"`);
    expect(section.slice(0, section.indexOf("<h2>") + 40)).not.toContain("turn");
  });

  it("ignore an old page number in the address", async () => {
    state.list = fill(8);
    for (const industries of ["99", "0", "2"]) expect(wide(await home({ industries }))).toBe(6);
  });

  it("show no wide arrows at six or fewer, and phone arrows from two", async () => {
    state.list = fill(6);
    const html = await home();
    expect(html).not.toContain("for-wide");
    expect(html).toContain("for-narrow");
  });

  // The PO, 23 Dec 2026: the industry section has its own switches. The table's switches never change it.
  describe("with their own switches (23 Dec 2026)", () => {
    const consumer = Array.from({ length: 3 }, (_, i) => row(`Shop ${i}`, "N", { industry: "Retail" }));
    const business = Array.from({ length: 3 }, (_, i) => row(`Desk ${i}`, "N", { industry: "Software", service_kind: "business" }));
    const minis = (html: string) => html.slice(html.indexOf('id="industries"'));

    it("show consumer terms at first, whatever the table shows", async () => {
      state.list = [...consumer, ...business];
      for (const params of [{}, { for: "business" }, { kind: "privacy" }] as Record<string, string>[]) {
        const html = minis(await home(params));
        expect(html).toContain("Retail");
        expect(html).not.toContain("Software");
      }
    });

    it("switch on their own, and keep the table's switches as they were", async () => {
      state.list = [...consumer, ...business];
      const html = minis(await home({ ifor: "business", kind: "privacy" }));
      expect(html).toContain("Software");
      expect(html).not.toContain("Retail");
      const hrefs = state.links.map((l) => String(l.href));
      // The table's own switch keeps the industry section's choice, and the other way round.
      expect(hrefs).toContain("/?kind=privacy&ifor=business");
      expect(hrefs).toContain("/?ifor=business");
      expect(hrefs).toContain("/?kind=privacy");
    });

    it("stay, with a line saying so, when the choice has no industry to show (26 Dec 2026)", async () => {
      state.list = [...consumer, ...business];
      const html = minis(await home({ ifor: "business", ikind: "privacy" }));
      expect(html).toContain("By industry");
      expect(html).toContain('<p class="industry-empty">We show an industry once three of its privacy policies are ranked.</p>');
      // The switches are still there to choose again.
      expect(state.links.map((l) => String(l.href))).toContain("/?ifor=business");
    });

    it("never say \"Top three in each\" (26 Dec 2026)", async () => {
      state.list = [...consumer, ...business];
      expect(await home()).not.toContain("Top three in each");
    });

    it("open an industry in the table in the section's own league", async () => {
      state.list = [...consumer, ...business];
      await home({ ifor: "business" });
      expect(state.links.map((l) => String(l.href))).toContain("/?for=business&ifor=business&i=Software");
    });
  });
});

describe("parent companies", () => {
  const d = (company: string, value: number, parent: string | null = null, more = {}) =>
    ({ id: company + value, company, title: "Terms", doc_type: "terms" as const, service_kind: "consumer", parent, score: { value, ranked: true }, ...more });
  const three = [d("A1", 80, "Alpha"), d("A2", 60, "Alpha"), d("B1", 50, "Beta"), d("B2", 40, "beta "), d("Gamma", 90), d("G2", 70, "Gamma")];

  it("rank by the average of their services' terms", () => {
    expect(parentTable(three).map((p) => [p.rank, p.company, p.score.value, p.services])).toEqual([
      [1, "Gamma", 80, ["G2", "Gamma"]],
      [2, "Alpha", 70, ["A1", "A2"]],
      [3, "Beta", 45, ["B1", "B2"]],
    ]);
  });

  it("count a service once, however many documents it has", () => {
    const rows = parentTable([...three, d("A1", 0, "Alpha")]);
    expect(rows.find((p) => p.company === "Alpha")!.score.value).toBe(50);
  });

  it("leave out privacy policies and parents with one service, and show nothing under three parents", () => {
    expect(parentTable([...three, d("Solo", 99), d("A3", 0, "Alpha", { doc_type: "privacy" })]).map((p) => p.company)).toEqual(["Gamma", "Alpha", "Beta"]);
    expect(parentTable(three.slice(0, 4))).toEqual([]);
  });

  // The PO, 28 Dec 2026: a row opens to show each document its score counts, best first, each a link.
  it("keep each document their score counts, best first, privacy policies left out", () => {
    const rows = parentTable([...three, d("A3", 0, "Alpha", { doc_type: "privacy" })]);
    expect(rows.find((p) => p.company === "Alpha")!.members.map((m) => [m.company, m.score.value])).toEqual([["A1", 80], ["A2", 60]]);
  });

  it("open on the home page to links for each document", async () => {
    state.list = [row("A1", "C", { parent: "Alpha" }), row("A2", "N", { parent: "Alpha" }), row("B1", "C", { parent: "Beta" }), row("B2", "N", { parent: "Beta" }), row("C1", "C", { parent: "Delta" }), row("C2", "N", { parent: "Delta" })];
    const html = await home();
    const section = html.slice(html.indexOf(copy.BY_PARENT));
    expect(section.match(/<details><summary>/g)?.length).toBe(3);
    const slugs = state.list.map((r) => String(r.slug));
    for (const slug of slugs) expect(state.links.map((l) => String(l.href))).toContain(`/d/${slug}`);
  });

  it("show on the home page only when there are enough", async () => {
    state.list = [row("A1", "C", { parent: "Alpha" }), row("A2", "N", { parent: "Alpha" })];
    expect(await home()).not.toContain(copy.BY_PARENT);
    state.list.push(row("B1", "C", { parent: "Beta" }), row("B2", "N", { parent: "Beta" }), row("C1", "C", { parent: "Delta" }), row("C2", "N", { parent: "Delta" }));
    expect(await home()).toContain(copy.BY_PARENT);
    // A service not yet in force does not count towards its parent.
    state.list = state.list.map((d) => (d.company === "C2" ? { ...d, effective_on: "2999-01-01" } : d));
    expect(await home()).not.toContain(copy.BY_PARENT);
  });
});

describe("our own privacy notice and terms", () => {
  const filled = { signed: "1 January 2030", company: "Sample Pte. Ltd., UEN 000, 1 Sample Road.", hostLogs: "30 days", keepEmails: "two years", keepAccounts: "six months", keepCopies: "one year" };

  it("stay closed and unlinked while any fact is blank", () => {
    expect(legalReady({ ...filled, company: " " })).toBe(false);
    expect(legalReady(filled)).toBe(true);
  });

  it("say where Supabase may handle data, dated with the change (21 Dec 2026)", () => {
    const handlers = privacyNotice(filled).find((s) => s.heading === "Who handles data for us")!.lines;
    expect(handlers.slice(handlers.indexOf("Our database is in Singapore."), handlers.indexOf("Our database is in Singapore.") + 3)).toEqual([
      "Our database is in Singapore.",
      "Supabase may handle its logs in other countries.",
      "Supabase lists the companies it uses.",
    ]);
  });

  it("say we keep the 18 or over tick, and that you can delete your own account (22 Dec 2026)", () => {
    const n = privacyNotice(filled);
    expect(n.find((s) => s.heading === "If you make an account")!.lines).toContain("We keep whether you ticked 18 or over, and when.");
    const rights = n.find((s) => s.heading === "Your rights")!.lines;
    expect(rights[rights.indexOf("You can ask us to close your account.") + 1]).toBe("You can also delete it yourself in Your account.");
  });

  it("make only a change that cuts your rights wait 30 days, dated with the change (22 Dec 2026)", () => {
    expect(termsOfUse(filled).find((s) => s.heading === "Changes to these terms")!.lines).toEqual([
      "We post every change here first.",
      "A change that cuts your rights applies 30 days later.",
      "Other changes apply when we post them.",
      "The date at the top shows the latest change.",
    ]);
    expect(LEGAL_FACTS.signed).toBe("29 December 2026"); // moved with the terms line, 29 Dec 2026
  });

  it("say we never train AI on your data, in both documents, naming AI once in each (29 Dec 2026)", () => {
    const n = privacyNotice(filled);
    const t = termsOfUse(filled);
    const after = (list: { heading: string }[], heading: string) => list[list.findIndex((s) => s.heading === heading) + 1].heading;
    expect(after(n, "The documents we read")).toBe("Training on your data");
    expect(after(t, "What a reading is")).toBe("Training on your data");
    expect(n.find((s) => s.heading === "Training on your data")!.lines).toEqual([
      "We never use your data to train AI models.",
      "That includes text you paste and emails you send.",
      "Anthropic may not train on anything we send it.",
    ]);
    expect(t.find((s) => s.heading === "Training on your data")!.lines).toEqual([
      "We never train AI on your data or content.",
      "That includes text you paste and emails you send.",
      "Anthropic may not train on anything we send it.",
    ]);
    for (const list of [n, t]) {
      const section = list.find((s) => s.heading === "Training on your data")!;
      expect(`${section.heading} ${section.lines.join(" ")}`.match(/\bAI\b/g)).toHaveLength(1);
    }
    // Who reads the text stays named where it was.
    expect(n.find((s) => s.heading === "The documents we read")!.lines.at(-1)).toBe("An AI model, Claude, made by Anthropic, reads each document.");
  });

  it("say what we never do: no sale, no ads, no tracking, no profile (29 Dec 2026)", () => {
    const n = privacyNotice(filled);
    expect(n[n.findIndex((s) => s.heading === "Who handles data for us") + 1].heading).toBe("What we never do");
    expect(n.find((s) => s.heading === "What we never do")!.lines).toEqual([
      "We never sell your data.",
      "We never share it with advertisers or data brokers.",
      "We use no ads, ad tools or tracking tools.",
      "We build no profile of you from what you view.",
    ]);
  });

  it("keep that promise true: no analytics, ad or tracking package (29 Dec 2026)", () => {
    // "We use no ads, ad tools or tracking tools." Adding any such package means changing those lines first.
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, Record<string, string> | undefined>;
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    const tracker = /analytics|insights|gtag|tagmanager|segment|mixpanel|posthog|amplitude|plausible|umami|hotjar|fullstory|logrocket|clarity|pixel|sentry|datadog|heap/i;
    expect(names.filter((n) => tracker.test(n))).toEqual([]);
  });

  it("never carry a blank or a drafting note once filled", () => {
    for (const s of [...privacyNotice(filled), ...termsOfUse(filled)]) {
      expect(s.lines.every((l) => l.trim().length > 0)).toBe(true);
      expect(s.lines.join(" ")).not.toMatch(/[[\]]|BLANK|CONFIRM|HELD|undefined/);
    }
  });

  it("are served only when ready", async () => {
    const { default: Privacy } = await import("@/app/privacy/page");
    const { default: Terms } = await import("@/app/terms/page");
    if (legalReady(LEGAL_FACTS)) {
      expect(renderToStaticMarkup(Privacy())).toContain("Privacy notice");
      expect(renderToStaticMarkup(Terms())).toContain("Terms of use");
    } else {
      expect(() => Privacy()).toThrow();
      expect(() => Terms()).toThrow();
    }
  });
});

describe("the launch migration", () => {
  const sql = readFileSync("supabase/migrations/20261217160000_launch.sql", "utf8");
  it("hides a reading that waits for an admin from everyone but its owner and admins", () => {
    // The whole rule, so nothing can be added beside it unseen.
    const rule = sql.match(/create policy "anyone can see documents outside the guard"[\s\S]*?;/)![0].replace(/\s+/g, " ");
    expect(rule).toBe(
      `create policy "anyone can see documents outside the guard" on public.documents for select using ( exists (select 1 from public.admins a where a.user_id = auth.uid()) or ( coalesce(regexp_replace(lower(industry), '\\s', '', 'g'), '') not in ('held') and (not awaiting_check or created_by = auth.uid()) ) );`,
    );
    expect(sql).toContain("awaiting_check = d.awaiting_check or coalesce((p_doc->>'awaiting_check')::boolean, false)");
  });
  it("keeps earlier versions private, and saves one only when the text changed", () => {
    expect(sql).toContain("alter table public.document_versions enable row level security;");
    expect(sql).toContain("revoke all on public.document_versions from anon, authenticated;");
    expect(sql).not.toMatch(/create policy[^;]*document_versions/);
    expect(sql).toContain("t.body is distinct from p_body");
    expect(sql.indexOf("insert into public.document_versions")).toBeLessThan(sql.indexOf("insert into public.document_texts"));
  });
  it("keeps a date we hold when the same text is read again, and leaves the live code's function in place", () => {
    expect(sql).toContain("effective_on = case when same_text and d.effective_on is not null then d.effective_on else (p_doc->>'effective_on')::date end");
    expect(sql.indexOf("same_text := exists")).toBeLessThan(sql.indexOf("insert into public.document_texts"));
    expect(sql).not.toMatch(/drop function|site_refused = false,/);
  });
  it("counts and adds a link under one lock", () => {
    expect(sql.indexOf("pg_advisory_xact_lock")).toBeLessThan(sql.indexOf(">= p_limit"));
    expect(sql).toContain("revoke execute on function public.add_document(text, text, text, uuid, int) from public, anon, authenticated;");
  });
  it("lets only the server save a reading", () => {
    expect(sql).toContain("revoke execute on function public.save_reading(uuid, jsonb, jsonb, text) from public, anon, authenticated;");
  });
});

describe("the free readings migration", () => {
  const sql = readFileSync("supabase/migrations/20261217170000_free_readings.sql", "utf8");
  it("counts every reading a person has had, not the links that failed, and caps links by the day", () => {
    expect(sql.match(/created_by = p_viewer and status <> 'failed'\) >= p_limit/g)).toHaveLength(2);
    expect(sql).toContain("interval '24 hours') >= 10");
    expect(sql.match(/pg_advisory_xact_lock/g)).toHaveLength(2);
  });
  it("lets pasted text in only for the person's own failed link, hidden from the start", () => {
    expect(sql).toContain("where id = p_document_id and created_by = p_viewer and status = 'failed' and paste_count < p_tries;");
    expect(sql).toContain("awaiting_check = true");
    expect(sql).toContain("revoke execute on function public.start_paste(uuid, uuid, int, int) from public, anon, authenticated;");
  });
});

describe("the new words", () => {
  it("keep to ten words a sentence, with no dashes and no barred words", () => {
    const lines = [copy.COMING_SOON, copy.startsOn("1 January 2027"), copy.notYetInForce("1 January 2027"), copy.parentLine("Sample"), copy.BY_PARENT, copy.BY_PARENT_NOTE, ...Object.values(copy.PASTE_OWN), copy.AWAITING_OWN, copy.AWAITING_OTHERS, copy.NEXT_INDUSTRIES, copy.PREVIOUS_INDUSTRIES, copy.FREE_USED, copy.TOO_MANY_LINKS];
    for (const s of lines.flatMap((l) => l.split(/(?<=\.)\s/))) {
      expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(10);
      expect(s).not.toMatch(/[–—]| - |\b(worst|bad|dangerous|avoid|unsafe|safe|trust|badge|seal|certified|approved|verified)\b/i);
    }
  });
});
