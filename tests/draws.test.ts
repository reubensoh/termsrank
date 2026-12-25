import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { drawRow, tokens } from "@/lib/draws";
import { costOf } from "@/lib/readers";
import { spend } from "@/lib/numbers";

// Made up readings only. No real document, no fetched text.
const sql = readFileSync("supabase/migrations/20261225070000_reading_draws.sql", "utf8");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });

describe("the table of every reading (the PO, 25 Dec 2026)", () => {
  it("is closed to the public, and the migration stops if it is ever open", () => {
    expect(sql).toContain("alter table public.reading_draws enable row level security;");
    expect(sql).toContain("revoke all on public.reading_draws from anon, authenticated;");
    expect(sql).toContain("raise exception 'reading_draws is open to the public'");
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).not.toMatch(/grant /i);
  });

  it("goes with its document, and records no person", () => {
    expect(sql).toContain("references public.documents (id) on delete cascade");
    expect(sql).not.toMatch(/auth\.users|user_id|email/);
  });

  it("keeps the cached text apart in the logs, so costs stay exact", () => {
    for (const t of ["reading_log", "reader_trials"])
      for (const c of ["cache_write_tokens", "cache_read_tokens"]) expect(sql).toContain(`alter table public.${t} add column if not exists ${c}`);
  });

  it("is never read by the site: only written, so a dropped quote reaches no page, export or post (counsel, 25 Dec 2026)", () => {
    const code = [...files("app"), ...files("lib")].filter((f) => f !== join("lib", "draws.ts"));
    for (const f of code) expect(readFileSync(f, "utf8"), f).not.toContain("reading_draws");
    const draws = readFileSync("lib/draws.ts", "utf8");
    expect(draws).not.toMatch(/\.select\(|\.update\(|\.upsert\(|\.delete\(/);
    for (const f of files("app")) expect(readFileSync(f, "utf8"), f).not.toMatch(/\.dropped\b|\bdropped:|\bsaid:/);
  });
});

describe("a kept reading", () => {
  const read = {
    points: [{ n: 1, label: "N", finding: "It says something.", quotes: [] }],
    said: [{ n: 1, label: "N" }],
    dropped: [{ n: 2, label: "C", text: "Made up words.", section: "" }],
    usage: { input_tokens: 100, output_tokens: 20, cache_creation_input_tokens: 5000, cache_read_input_tokens: null },
  };

  it("says who read it, with which instructions, the text's fingerprint and all four token counts", () => {
    const row = drawRow("doc-1", read, { role: "trial", model: "claude-opus-5-5", promptVersion: "next", text: "Made up terms." });
    expect(row).toMatchObject({ document_id: "doc-1", role: "trial", why: null, model: "claude-opus-5-5", prompt_version: "next" });
    expect(row).toMatchObject({ input_tokens: 100, output_tokens: 20, cache_write_tokens: 5000, cache_read_tokens: 0 });
    expect(row.text_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.dropped).toEqual(read.dropped);
  });

  it("counts missing token figures as none", () => {
    expect(tokens({})).toEqual({ input_tokens: 0, output_tokens: 0, cache_write_tokens: 0, cache_read_tokens: 0 });
  });
});

describe("what cached text costs", () => {
  it("prices text written to the cache at 1.25 times input, and text read from it at a twentieth", () => {
    expect(costOf("claude-opus-5-5", 0, 0, 1_000_000, 0)).toBeCloseTo(5);
    expect(costOf("claude-opus-5-5", 0, 0, 0, 1_000_000)).toBeCloseTo(0.2);
    expect(costOf("claude-sonnet-5-5", 0, 0, 1_000_000, 1_000_000)).toBeCloseTo(2.6);
    expect(costOf("claude-opus-5-5", 1_000_000, 100_000)).toBeCloseTo(6);
  });

  it("adds cached text to the day's spend", () => {
    const now = new Date("2026-12-25T06:00:00Z");
    const s = spend([{ at: "2026-12-25T01:00:00Z", input: 0, output: 0, cacheWrite: 1_000_000, cacheRead: 1_000_000 }], now);
    expect(s.today.usd).toBeCloseTo(5.2);
  });
});
