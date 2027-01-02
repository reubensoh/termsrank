import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ serverClient: () => ({}) }));
const { countsAsView } = await import("@/lib/views");
const { privacyNotice } = await import("@/lib/legal");

const browser = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15";
const h = (fields: Record<string, string>) => new Headers(fields);
const published = { awaiting_check: false };

describe("counting a view", () => {
  it("counts a person opening a published page", () => {
    expect(countsAsView(h({ "user-agent": browser }), null, published)).toBe(true);
    expect(countsAsView(h({ "user-agent": browser }), { isAdmin: false }, published)).toBe(true);
  });

  it("never counts an admin, a reading waiting to be published, or a prefetch", () => {
    expect(countsAsView(h({ "user-agent": browser }), { isAdmin: true }, published)).toBe(false);
    expect(countsAsView(h({ "user-agent": browser }), null, { awaiting_check: true })).toBe(false);
    expect(countsAsView(h({ "user-agent": browser, "next-router-prefetch": "1" }), null, published)).toBe(false);
    expect(countsAsView(h({ "user-agent": browser, "sec-purpose": "prefetch" }), null, published)).toBe(false);
  });

  it("never counts robots, link previews or scripts", () => {
    for (const agent of ["", "Googlebot/2.1", "facebookexternalhit/1.1", "WhatsApp/2.23", "LinkedInBot/1.0", "curl/8.4.0", "python-requests/2.31", "HeadlessChrome/120"])
      expect(countsAsView(h(agent ? { "user-agent": agent } : {}), null, published), agent).toBe(false);
  });

  it("keeps only the document, the day and the count, for the server key alone", () => {
    const sql = readFileSync("supabase/migrations/20261220170000_document_views.sql", "utf8");
    expect(sql).toContain("primary key (document_id, day)");
    const code = sql.replace(/--.*$/gm, "");
    expect(code).not.toMatch(/\bip\b|user_id|created_by|agent|cookie/i);
    expect(sql).toContain("revoke all on public.document_views from anon, authenticated;");
    expect(sql).toContain("grant execute on function public.count_view(uuid) to service_role;");
    expect(sql).toContain("on conflict (document_id, day) do update set views = public.document_views.views + 1");
  });

  it("is counted from the document page, after the page is sent", () => {
    const page = readFileSync("app/d/[slug]/page.tsx", "utf8");
    expect(page).toContain("if (countsAsView(h, viewer ?? (await getViewer()), doc) && firstOpening(h, doc.id)) after(() => countView(doc.id));");
  });

  it("is told in the privacy notice", () => {
    const facts = { company: "x", hostLogs: "x", keepEmails: "x", keepAccounts: "x", keepCopies: "x" } as never;
    const lines = privacyNotice(facts).flatMap((s) => s.lines);
    expect(lines).toContain("We count how often each page is viewed and shared. We do not record who did either.");
  });
});

describe("one person reopening a page (the security fixes, 2 Jan 2027)", () => {
  it("counts the first opening, not a reload within half an hour, and again after it", async () => {
    const { firstOpening, SEEN_FOR } = await import("@/lib/views");
    const one = h({ "user-agent": browser, "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
    const t = 1_800_000_000_000;
    expect(firstOpening(one, "doc-a", t)).toBe(true);
    expect(firstOpening(one, "doc-a", t + 1000)).toBe(false);
    expect(firstOpening(one, "doc-b", t + 1000)).toBe(true);
    expect(firstOpening(h({ "user-agent": browser, "x-forwarded-for": "203.0.113.6" }), "doc-a", t + 1000)).toBe(true);
    expect(firstOpening(one, "doc-a", t + SEEN_FOR + 1)).toBe(true);
  });

  it("keeps it in memory only: nothing about the person reaches the database", () => {
    const src = readFileSync("lib/views.ts", "utf8");
    expect(src).toContain("const seen = new Map<string, number>()");
    expect(src).not.toMatch(/rpc\("count_view", \{[^}]*(address|agent|key)/);
    expect(readFileSync("app/d/[slug]/page.tsx", "utf8").match(/firstOpening\(h, doc\.id\)/g)).toHaveLength(2);
  });
});
