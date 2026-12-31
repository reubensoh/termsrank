import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { READING_BOX } from "@/lib/copy";
import { boxFrom, myReading, stateOf, type MineRow } from "@/lib/my-reading";
import { POLL_CAP_MS, POLL_MS, STACK } from "@/app/_ui/reading-box";
import { WAITING_MARK } from "@/lib/wait-list";
import { readingName } from "@/lib/reading-name";

const NOW = Date.parse("2099-01-01T12:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();
const row = (over: Partial<MineRow> = {}): MineRow => ({
  slug: "example-com-terms",
  url: "https://legal.example.com/terms",
  status: "reading",
  error: null,
  created_at: ago(2),
  read_at: null,
  awaiting_check: false,
  ...over,
});

describe("the corner box's state (the PO, 29 Dec 2026)", () => {
  it("says reading, ready, couldn't read or in the queue, each only for a while", () => {
    expect(stateOf(row(), NOW)).toBe("reading");
    expect(stateOf(row({ status: "queued" }), NOW)).toBe("reading");
    expect(stateOf(row({ created_at: ago(61) }), NOW)).toBeNull();
    expect(stateOf(row({ status: "done", read_at: ago(1) }), NOW)).toBe("ready");
    expect(stateOf(row({ status: "done", read_at: ago(11) }), NOW)).toBeNull();
    // Read, but waiting for our check: not "ready", as the page shows the member a notice, not the reading.
    expect(stateOf(row({ status: "done", read_at: ago(1), awaiting_check: true }), NOW)).toBe("check");
    // An admin's re-read of an older link keeps the member's id, but isn't news to them.
    expect(stateOf(row({ status: "done", created_at: ago(5 * 60), read_at: ago(1) }), NOW)).toBeNull();
    expect(stateOf(row({ status: "done", created_at: ago(5 * 60), read_at: ago(1), awaiting_check: true }), NOW)).toBeNull();
    expect(stateOf(row({ status: "failed" }), NOW)).toBe("failed");
    expect(stateOf(row({ status: "failed", created_at: ago(31) }), NOW)).toBeNull();
    expect(stateOf(row({ status: "queued", error: WAITING_MARK, created_at: ago(2 * 24 * 60) }), NOW)).toBe("queue");
    expect(stateOf(row({ status: "queued", error: WAITING_MARK, created_at: ago(4 * 24 * 60) }), NOW)).toBeNull();
  });

  it("lists every link with something to say, newest first, with the site's address (stacked, 30 Dec 2026)", () => {
    const box = boxFrom(
      [row({ slug: "old", created_at: ago(5) }), row({ slug: "new", created_at: ago(1), status: "done", read_at: ago(0) }), row({ slug: "x", created_at: ago(3) })],
      NOW,
    );
    expect(box).toEqual({
      items: [
        { state: "ready", slug: "new", address: "legal.example.com" },
        { state: "reading", slug: "x", address: "legal.example.com" },
        { state: "reading", slug: "old", address: "legal.example.com" },
      ],
    });
    expect(boxFrom([row({ status: "done", read_at: ago(30) })], NOW)).toBeNull();
  });
});

describe("only the member's own links, never cached, never a view", () => {
  it("filters by the signed-in member's id on the server, and shows nothing if the read fails", async () => {
    const calls: unknown[][] = [];
    const chain = {
      select: (...a: unknown[]) => (calls.push(["select", ...a]), chain),
      eq: (...a: unknown[]) => (calls.push(["eq", ...a]), chain),
      gte: (...a: unknown[]) => (calls.push(["gte", ...a]), chain),
      order: () => chain,
      limit: async () => ({ data: [row({ created_at: ago(1) })], error: null }),
    };
    const box = await myReading("user-1", { from: () => chain } as never, NOW);
    expect(calls).toContainEqual(["eq", "created_by", "user-1"]);
    expect(box?.items[0].state).toBe("reading");
    const bad = { select: () => bad, eq: () => bad, gte: () => bad, order: () => bad, limit: async () => ({ data: null, error: { message: "no" } }) };
    expect(await myReading("user-1", { from: () => bad } as never, NOW)).toBeNull();
  });

  it("the route takes no id from the browser, is never cached, and counts nothing", () => {
    const route = readFileSync("app/api/my-reading/route.ts", "utf8");
    expect(route).toContain('export const dynamic = "force-dynamic";');
    expect(route).toContain("no-store");
    expect(route).toContain("myReading(viewer.id)");
    expect(route).not.toMatch(/searchParams|request\.|countView|countShare|countsAsView/);
  });

  it("asks every 15 seconds while reading, the tab is in view and the member is elsewhere, and stops after 30 minutes", () => {
    expect(POLL_MS).toBe(15_000);
    expect(POLL_CAP_MS).toBe(30 * 60_000);
    const box = readFileSync("app/_ui/reading-box.tsx", "utf8");
    expect(box).toContain('if (stop || document.visibilityState !== "visible") return;');
    expect(box).toContain("const polling = running(visible) > 0;");
    // No poller outlives its effect, and at the cap one last look closes a box that would go stale.
    expect(box).toContain("if (stop) return;");
    expect(box).toContain("stop = true;");
    expect(box).toContain("!timer && !inFlight && !stop");
    expect(box).toContain('const done = next?.items.filter((item) => item.state !== "reading") ?? [];');
    expect(box).toContain("take(done.length ? { items: done } : null);");
    expect(box).not.toMatch(/localStorage|sessionStorage|document\.cookie/);
  });

  it("shows to signed-in visitors only, hides on the document's own page, and never names an industry", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toContain("viewer ? myReading(viewer.id) : null,");
    expect(layout).toContain("{viewer && <ReadingBox initial={box} />}");
    const box = readFileSync("app/_ui/reading-box.tsx", "utf8");
    expect(box).toContain("const onItsPage = (item: BoxItem) => path === `/d/${item.slug}`;");
    expect(box).toContain("const visible = items.filter((item) => !onItsPage(item) && !closed.has(keyOf(item)));");
    expect(box).not.toMatch(/industry/);
    expect(readFileSync("lib/my-reading.ts", "utf8")).not.toMatch(/industry/);
  });
});

describe("the box's words (signed by the PO, 29 and 30 Dec 2026)", () => {
  it("uses the CMO's words, status words only", () => {
    // The box shows only once the reading screen is minimised, so it no longer says to carry on (30 Dec 2026).
    expect(READING_BOX.reading.line).toBe("It can take a few minutes.");
    expect(READING_BOX.more(1)).toBe("and 1 more running");
    expect(READING_BOX.spoken("legal.epicgames.com")).toBe("Your reading of legal.epicgames.com is ready.");
    expect(READING_BOX.spokenCheck("legal.epicgames.com")).toBe("We've read legal.epicgames.com. It's not published yet.");
    expect(READING_BOX.check.link).toBe("See why");
    expect(JSON.stringify(READING_BOX)).not.toMatch(/checked|verified/i);
  });
});

describe("a new reading reaches the box (the review, 29 Dec 2026)", () => {
  it("the reading page says it opened, and the box asks once", () => {
    expect(readFileSync("app/_ui/live.tsx", "utf8")).toContain("window.dispatchEvent(new Event(READING_OPENED));");
    expect(readFileSync("app/_ui/reading-box.tsx", "utf8")).toContain("window.addEventListener(READING_OPENED, opened);");
  });

  it("shows the reading screen's moving bar while reading, and nothing moves for anyone who asks for less motion (30 Dec 2026)", () => {
    const box = readFileSync("app/_ui/reading-box.tsx", "utf8");
    expect(box).toContain('{item.state === "reading" && <div className="pulse rb-pulse" aria-hidden="true" />}');
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".reading-box .rb-pulse {");
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important;/);
  });

  it("stacks up to three readings on a computer, newest at the bottom, and only the newest on a phone (30 Dec 2026)", () => {
    expect(STACK).toBe(3);
    const box = readFileSync("app/_ui/reading-box.tsx", "utf8");
    expect(box).toContain("const shown = visible.slice(0, STACK);");
    // Past the stack, the newest box says how many more are running; a phone counts every other one.
    expect(box).toContain("const pastStack = running(visible.slice(STACK));");
    expect(box).toContain("const pastNewest = running(visible.slice(1));");
    // Each box closes on its own.
    expect(box).toContain("onClick={() => setClosed(new Set([...closed, keyOf(item)]))}");
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain("flex-direction: column-reverse;");
    expect(css).toMatch(/@media \(max-width: 640px\) \{[^}]*\}[\s\S]*?\.reading-box \+ \.reading-box \{ display: none; \}/);
  });

  it("keeps the footer reachable above the phone bar, and indexes who added a document", () => {
    expect(readFileSync("app/globals.css", "utf8")).toContain("body:has(.reading-box) footer");
    expect(readFileSync("supabase/migrations/20261229060000_documents_created_by_index.sql", "utf8")).toContain("(created_by, created_at desc)");
  });
});

// The PO, 31 Dec 2026: Minimise this screen shrinks the reading screen into its corner box, as a view transition.
describe("the reading screen shrinks into its box", () => {
  const box = readFileSync("app/_ui/reading-box.tsx", "utf8");
  const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
  const css = readFileSync("app/globals.css", "utf8");

  it("gives the screen and its box the same name, a safe one, only for this reading", () => {
    expect(readingName("legal.yahoo.com-us-en-yahoo-terms-otos-index-html-tk5m")).toBe("reading-legal_yahoo_com-us-en-yahoo-terms-otos-index-html-tk5m");
    expect(readingName("a b/c")).toMatch(/^reading-[a-zA-Z0-9_-]+$/);
    expect(box).toContain('name={readingName(item.slug)} share="morph" default="none"');
    expect(page).toContain('name={readingName(doc.slug)} share="morph" default="none"');
  });

  it("names a reading still running, never a failed one", () => {
    expect(page).toContain("return failed ? panel : (");
  });

  it("moves only on these two, and keeps still for those who ask for less motion", () => {
    expect(css).toContain("::view-transition-group(.morph) { animation-duration: 350ms;");
    const calm = css.slice(css.indexOf("::view-transition-group(.morph)"));
    expect(calm).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*::view-transition-group\(\.morph\) \{ animation-duration: 0s; \}/);
  });
});
