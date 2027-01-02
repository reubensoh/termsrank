import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ARCHIVE_AGENT, ARCHIVE_BOTS, archiveAddress, inBackground, keepArchiveCopy, snapshotOf } from "@/lib/archive-copy";

// The Archive and every robots.txt are faked. Addresses and hashes are made up.
function fakeDb(held: string | null) {
  const updates: Record<string, unknown>[] = [];
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { archived_hash: held } }) }) }),
      update: (row: Record<string, unknown>) => ({ eq: async () => (updates.push(row), { error: null }) }),
    }),
  };
  return { db: db as never, updates };
}
const SNAP = "https://web.archive.org/web/20261229010203/https://shop.test/terms";
const saved = (asked: { url?: string; agent?: string; n: number }) =>
  (async (u: string, init: RequestInit) => {
    asked.n++;
    asked.url = u;
    asked.agent = (init.headers as Record<string, string>)["user-agent"];
    return { ok: true, status: 200, url: SNAP, headers: { get: () => null } };
  }) as unknown as typeof fetch;
const open = async () => ({ allowed: true });

describe("the independent copy of a page we read (29 Dec 2026, cleared with conditions)", () => {
  it("sends only a plain public address: a query, a login part, a port or a shared host is skipped, not stripped", () => {
    expect(archiveAddress("https://shop.test/terms#s3")).toBe("https://shop.test/terms");
    expect(archiveAddress("https://shop.test/terms?ref=someone")).toBeNull();
    expect(archiveAddress("https://me:pw@shop.test/terms")).toBeNull();
    expect(archiveAddress("https://shop.test:8443/terms")).toBeNull();
    expect(archiveAddress("https://docs.google.com/document/d/abc")).toBeNull();
    expect(archiveAddress("https://someone.substack.com/terms")).toBeNull();
    expect(archiveAddress("not a url")).toBeNull();
  });

  it("finds the copy's address from where the Archive sends us, or the address it names", () => {
    const none = { get: () => null };
    expect(snapshotOf({ url: SNAP, headers: none })).toBe(SNAP);
    expect(snapshotOf({ url: "https://web.archive.org/save/x", headers: { get: () => "/web/20261229010203/https://shop.test/terms" } })).toBe(SNAP);
    expect(snapshotOf({ url: "https://web.archive.org/save/x", headers: none })).toBeNull();
  });

  it("keeps the copy's address, time, fingerprint and status, asked with a plain name and no key", async () => {
    const { db, updates } = fakeDb(null);
    const asked = { n: 0 } as { url?: string; agent?: string; n: number };
    await keepArchiveCopy(db, "doc-1", "https://shop.test/terms", "hash-a", { publicBound: true, get: saved(asked), robots: open, on: true });
    expect(asked.url).toBe("https://web.archive.org/save/https://shop.test/terms");
    expect(asked.agent).toBe(ARCHIVE_AGENT);
    expect(ARCHIVE_AGENT).toBe("TermsRank (+https://termsrank.com/method)");
    expect(updates).toEqual([{ archive_url: SNAP, archived_at: expect.any(String), archived_hash: "hash-a", archive_status: "saved" }]);
  });

  it("asks for nothing: the same text, a reading not bound to be public, switched off, or a site that keeps the Archive out", async () => {
    const asked = { n: 0 };
    const get = saved(asked);
    await keepArchiveCopy(fakeDb("hash-a").db, "d", "https://shop.test/terms", "hash-a", { publicBound: true, get, robots: open, on: true });
    await keepArchiveCopy(fakeDb(null).db, "d", "https://shop.test/terms", "hash-a", { publicBound: false, get, robots: open, on: true });
    await keepArchiveCopy(fakeDb(null).db, "d", "https://shop.test/terms", "hash-a", { publicBound: true, get, robots: open, on: false });
    for (const bot of ARCHIVE_BOTS) {
      const robots = async (_: URL, b: string) => ({ allowed: b !== bot });
      await keepArchiveCopy(fakeDb(null).db, "d", "https://shop.test/terms", "hash-a", { publicBound: true, get, robots, on: true });
    }
    expect(ARCHIVE_BOTS).toEqual(["archive.org_bot", "ia_archiver"]);
    expect(asked.n).toBe(0);
  });

  it("tries at most twice, then records a failure and never fails the reading", async () => {
    const logged: unknown[][] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => void logged.push(a));
    const { db, updates } = fakeDb(null);
    let n = 0;
    const busy = (async () => (n++, { ok: false, status: 429, url: "https://web.archive.org/save/x", headers: { get: () => null } })) as unknown as typeof fetch;
    await expect(keepArchiveCopy(db, "d", "https://shop.test/terms", "hash-a", { publicBound: true, get: busy, robots: open, on: true })).resolves.toBeUndefined();
    expect(n).toBe(2);
    expect(updates).toEqual([{ archived_at: expect.any(String), archive_status: "failed" }]);
    // Each refusal logs only its status code and the address sent (29 Dec 2026).
    expect(logged).toEqual([["archive copy refused", "https://shop.test/terms", 429], ["archive copy refused", "https://shop.test/terms", 429]]);
    const broken = (async () => { throw new Error("no answer"); }) as unknown as typeof fetch;
    await expect(keepArchiveCopy(fakeDb(null).db, "d", "https://shop.test/terms", "hash-a", { publicBound: true, get: broken, robots: open, on: true })).resolves.toBeUndefined();
    spy.mockRestore();
  });

  it("is asked after the save, only for pages we fetched and readings bound to be public, and its columns stay private", () => {
    const run = readFileSync("lib/run-reading.ts", "utf8");
    expect(run).toContain("if (!pasted || opts.fetched) {");
    expect(run).toContain('publicBound: !awaiting && industry !== "Held"');
    expect(run).toContain("await inBackground(() => keepArchiveCopy(db, documentId, archive.at, archive.hash, { publicBound: archive.publicBound }));");
    expect(run.indexOf("keepArchiveCopy(db")).toBeGreaterThan(run.indexOf('db.rpc("save_reading"'));
    // The change check fetched the page itself, so its new version is copied too.
    // The change check no longer reads anything (the PO, 2 Jan 2027), so it asks for no copy.
    expect(readFileSync("lib/change-check.ts", "utf8")).not.toContain("runReading");
    const sql = readFileSync("supabase/migrations/20261229010000_archive_copy.sql", "utf8");
    expect(sql).toContain("array['archive_url', 'archived_at', 'archived_hash', 'archive_status']");
    expect(sql).toContain("raise exception 'an archive column is open to the public'");
  });
});

describe("the copy runs after the reading's reply (29 Dec 2026)", () => {
  it("returns before the Archive answers, inside a request", async () => {
    let ran = false;
    let held: (() => Promise<void>) | null = null;
    const later = ((job: () => Promise<void>) => void (held = job)) as never;
    await inBackground(async () => {
      await new Promise((r) => setTimeout(r, 50));
      ran = true;
    }, later);
    expect(ran).toBe(false);
    expect(held).not.toBeNull();
  });

  it("is simply awaited outside a request, as in a script", async () => {
    let ran = false;
    const outside = (() => {
      throw new Error("after() outside a request");
    }) as never;
    await inBackground(async () => void (ran = true), outside);
    expect(ran).toBe(true);
  });
});

describe("the dated record in our words (29 Dec 2026)", () => {
  it("is in the terms, and on the method page with the Archive line while the copy is on", async () => {
    const { LEGAL_FACTS } = await import("@/lib/legal");
    expect(readFileSync("lib/legal.ts", "utf8")).toContain('"A company can change its document after we read it.",\n      // Signed by the PO, 29 Dec 2026: the dated record, stated in advance.\n      "A reading covers the text as it was that day.",');
    expect(LEGAL_FACTS.signed).toBe("29 December 2026");
    const method = readFileSync("app/method/page.tsx", "utf8");
    expect(method).toContain("<p>{METHOD_KEEP[0]}</p>\n          {ARCHIVE_ON && <p>{METHOD_KEEP[1]}</p>}");
  });
});
