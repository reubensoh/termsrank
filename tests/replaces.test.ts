import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as copy from "@/lib/copy";
import { replacementOf } from "@/lib/replacement-of";
import { circles, sourceOf, versionsOf } from "@/lib/replaces";

// Made up documents only. The clock is set by hand.
const state = vi.hoisted(() => ({ list: [] as Record<string, unknown>[] }));
vi.mock("@/lib/supabase/server", () => {
  const q: Record<string, unknown> = { select: () => q, eq: () => q, order: async () => ({ data: state.list }) };
  return { visitorClient: async () => ({ from: () => q }), getViewer: async () => null };
});
const { loadLeague } = await import("@/lib/league");

const row = (id: string, more: Record<string, unknown> = {}) => ({
  id, slug: id, url: `https://shop.test/${id}`, company: "Shop", title: "Terms", doc_type: "terms", service_kind: "consumer", industry: "Shopping",
  read_at: "2026-12-17T00:00:00Z", effective_on: null as string | null, replaces: null as string | null, parent: null,
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "N" })), ...more,
});
const now = row("terms");
const y2027 = row("terms2027", { replaces: "terms", effective_on: "2027-01-01" });
const y2028 = row("terms2028", { replaces: "terms2027", effective_on: "2028-01-01" });
const on = (day: string) => vi.setSystemTime(new Date(`${day}T00:00:00Z`));
const table = async () => (await loadLeague()).leagues["consumer-terms"].rows.map((d) => d.id);
const soon = async () => (await loadLeague()).upcoming.map((d) => d.id);

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

describe("a new version", () => {
  it("takes the old one's place on its date, with one place in the table throughout", async () => {
    state.list = [now, y2027];
    on("2026-12-31");
    expect([await table(), await soon()]).toEqual([["terms"], ["terms2027"]]);
    on("2027-01-01");
    expect([await table(), await soon()]).toEqual([["terms2027"], []]);
  });

  it("works again for the version after that", async () => {
    state.list = [now, y2027, y2028];
    on("2027-06-01");
    expect([await table(), await soon()]).toEqual([["terms2027"], ["terms2028"]]);
    on("2028-01-01");
    expect(await table()).toEqual(["terms2028"]);
    expect(sourceOf(y2028, [now, y2027, y2028])).toBe("https://shop.test/terms");
  });

  it("does not push the old one out while the new one is hidden", async () => {
    state.list = [now, row("terms2027", { replaces: "terms", effective_on: "2027-01-01", industry: "Held" })];
    on("2027-02-01");
    expect(await table()).toEqual(["terms"]);
  });

  it("leaves two documents alone when nobody has linked them", async () => {
    state.list = [now, row("other", { effective_on: "2027-01-01" })];
    on("2027-02-01");
    expect((await table()).sort()).toEqual(["other", "terms"]);
  });

  it("is the latest in force, or else the next to come", () => {
    const a = row("a", { replaces: "terms", effective_on: "2027-01-01" });
    const b = row("b", { replaces: "terms", effective_on: "2028-01-01" });
    on("2026-12-31");
    expect(versionsOf(now, [now, b, a]).newer?.id).toBe("a");
    on("2027-06-01");
    expect(versionsOf(now, [now, b, a]).newer?.id).toBe("a");
    on("2028-06-01");
    expect(versionsOf(now, [now, a, b]).newer?.id).toBe("b");
  });

  it("never loops, even on a circle in the data", () => {
    const [a, b] = [row("a", { replaces: "b" }), row("b", { replaces: "a" })];
    expect(sourceOf(a, [a, b])).toBe("https://shop.test/b");
    expect(circles("a", "b", [a, b])).toBe(true);
    expect(circles("x", "a", [a, b])).toBe(false);
  });
});

describe("the question to the database", () => {
  const ask = async (data: unknown) => {
    const calls: unknown[][] = [];
    const q: Record<string, unknown> = new Proxy({}, { get: (_t, k: string) => (k === "maybeSingle" ? async () => ({ data }) : (...a: unknown[]) => (calls.push([k, ...a]), q)) });
    return { found: await replacementOf({ from: () => q } as never, "terms"), calls };
  };
  it("takes only a finished, published version that is in force today", async () => {
    on("2027-01-01");
    const { found, calls } = await ask({ slug: "new", effective_on: "2027-01-01", industry: "Shopping" });
    expect(found?.slug).toBe("new");
    expect(calls).toEqual(expect.arrayContaining([["eq", "replaces", "terms"], ["eq", "status", "done"], ["eq", "awaiting_check", false], ["or", "effective_on.is.null,effective_on.lte.2027-01-01"]]));
  });
  it("ignores a hidden one", async () => {
    expect((await ask({ slug: "new", effective_on: null, industry: "Held" })).found).toBeNull();
  });
});

describe("the words and the migration", () => {
  it("keep to ten words a sentence, with no dashes and no barred words", () => {
    for (const s of [copy.newVersion("1 January 2027"), copy.REPLACED, copy.SEE_NEW, copy.SEE_NOW, copy.SEE_OLD, copy.replacedOn("1 January 2027")]) {
      expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(10);
      expect(s).not.toMatch(/[–—]|\b(worst|bad|dangerous|avoid|unsafe|safe|trust|badge|seal|certified|approved|verified)\b/i);
    }
  });
  it("cannot point a document at itself, and survive the old one's removal", () => {
    const sql = readFileSync("supabase/migrations/20261217180000_replaces.sql", "utf8");
    expect(sql).toContain("on delete set null");
    expect(sql).toContain("check (replaces <> id)");
    expect(sql).toContain("drop function if exists public.save_reading(uuid, jsonb, jsonb);");
  });
});
