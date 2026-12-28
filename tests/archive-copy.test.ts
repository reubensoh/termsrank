import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARCHIVE_ON, archiveAddress, keepArchiveCopy, snapshotOf } from "@/lib/archive-copy";

// The Archive is never called: its answer is faked. Addresses and hashes are made up.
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
const answer = (url: string, status = 200, named: string | null = null) =>
  (async () => ({ ok: status < 400, status, url, headers: { get: (n: string) => (n === "content-location" ? named : null) } })) as unknown as typeof fetch;

describe("the independent copy of a page we read (29 Dec 2026)", () => {
  it("stays off until it is cleared", () => {
    expect(ARCHIVE_ON).toBe(false);
  });

  it("sends only the page, never a query string or fragment", () => {
    expect(archiveAddress("https://shop.test/terms?ref=someone&x=1#s3")).toBe("https://shop.test/terms");
  });

  it("finds the copy's address from where the Archive sends us, or the address it names", () => {
    const none = { get: () => null };
    expect(snapshotOf({ url: "https://web.archive.org/web/20261229010203/https://shop.test/terms", headers: none })).toBe("https://web.archive.org/web/20261229010203/https://shop.test/terms");
    expect(snapshotOf({ url: "https://web.archive.org/save/https://shop.test/terms", headers: { get: () => "/web/20261229010203/https://shop.test/terms" } })).toBe("https://web.archive.org/web/20261229010203/https://shop.test/terms");
    expect(snapshotOf({ url: "https://web.archive.org/save/x", headers: none })).toBeNull();
  });

  it("keeps the copy's address, time and text fingerprint", async () => {
    const { db, updates } = fakeDb(null);
    let asked = "";
    const get = (async (u: string) => ((asked = u), { ok: true, status: 200, url: "https://web.archive.org/web/20261229010203/https://shop.test/terms", headers: { get: () => null } })) as unknown as typeof fetch;
    await keepArchiveCopy(db, "doc-1", "https://shop.test/terms?utm=1", "hash-a", get, true);
    expect(asked).toBe("https://web.archive.org/save/https://shop.test/terms");
    expect(updates).toEqual([{ archive_url: "https://web.archive.org/web/20261229010203/https://shop.test/terms", archived_at: expect.any(String), archived_hash: "hash-a" }]);
  });

  it("asks for no new copy of the same text, and nothing at all while off", async () => {
    let calls = 0;
    const get = (async () => (calls++, { ok: true, url: "", headers: { get: () => null } })) as unknown as typeof fetch;
    await keepArchiveCopy(fakeDb("hash-a").db, "doc-1", "https://shop.test/terms", "hash-a", get, true);
    await keepArchiveCopy(fakeDb(null).db, "doc-1", "https://shop.test/terms", "hash-a", get);
    expect(calls).toBe(0);
  });

  it("never fails the reading: a refusal or an error is only logged", async () => {
    const { db, updates } = fakeDb(null);
    await expect(keepArchiveCopy(db, "doc-1", "https://shop.test/terms", "hash-a", answer("https://web.archive.org/save/x", 429), true)).resolves.toBeUndefined();
    const broken = (async () => { throw new Error("no answer"); }) as unknown as typeof fetch;
    await expect(keepArchiveCopy(db, "doc-1", "https://shop.test/terms", "hash-a", broken, true)).resolves.toBeUndefined();
    expect(updates).toEqual([]);
  });

  it("is asked only for pages we fetched, never pasted text, and its columns stay private", () => {
    expect(readFileSync("lib/run-reading.ts", "utf8")).toContain("if (!pasted) await keepArchiveCopy(db, documentId, page.url || url, textHash(page.text));");
    const sql = readFileSync("supabase/migrations/20261229010000_archive_copy.sql", "utf8");
    expect(sql).toContain("raise exception 'archive_url is open to the public'");
    expect(readFileSync("supabase/migrations/20261228030000_rank_every_document.sql", "utf8")).not.toContain("archive_url");
  });
});
