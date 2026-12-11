import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { barLabel, TABLE_CAPTION } from "@/lib/copy";

// Made up documents: no real company, no fetched text.
const row = (id: string, company: string, value: number, rank: number) => ({
  id,
  slug: id,
  company,
  title: "Terms",
  doc_type: "terms" as const,
  industry: "Samples",
  score: { value, ranked: true },
  rank,
});
const table = [row("a", "Sample One", 78.1, 1), row("b", "Sample Two", 62.5, 2), row("c", "Sample Three", 41.7, 3)];

vi.mock("@/app/actions", () => ({ search: vi.fn() }));
vi.mock("@/lib/league", async (real) => ({
  ...(await real<typeof import("@/lib/league")>()),
  loadLeague: async () => ({ docs: table, table, median: 62.5 }),
}));
const { default: Home } = await import("@/app/page");
const html = renderToStaticMarkup(await Home({ searchParams: Promise.resolve({}) } as never));

describe("the league table", () => {
  it("tells screen readers how it is ranked", () => {
    expect(html).toContain(`<caption class="sr">${TABLE_CAPTION}</caption>`);
    expect(html).toMatch(/<th class="sc"[^>]*aria-sort="descending"[^>]*>Score<\/th>/);
  });

  it("labels each bar with its own score", () => {
    for (const d of table) expect(html).toContain(`role="img" aria-label="${barLabel(d.score.value)}"`);
  });

  it("sets the median for the column hairline", () => {
    expect(html).toContain("--med:0.625");
  });

  it("centres the hairline on the tick, and hides both where bars are hidden", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const line = css.match(/\.board td\.sc::after\s*{[^}]*}/)?.[0] ?? "";
    expect(line).toContain("margin-left: -0.5px");
    expect(line).toContain("calc(var(--pad) + var(--bx) + var(--gap) + (100% - 2 * var(--pad) - var(--bx) - var(--gap)) * var(--med))");
    const phone = css.match(/@media \(max-width: 640px\)\s*{[^@]*table\.board[^@]*}/)?.[0] ?? "";
    expect(phone).toMatch(/\.board \.bar, \.board td\.sc::after\s*{\s*display:\s*none/);
  });
});

describe("the signed table lines", () => {
  it("keep their words exactly", () => {
    expect(TABLE_CAPTION).toBe("Ranked by score, highest first.");
    expect(barLabel(62.5)).toBe("Score 62.5 out of 100.");
    expect(barLabel(70)).toBe("Score 70.0 out of 100.");
  });

  it("stay short, with no dashes", () => {
    for (const line of [TABLE_CAPTION, barLabel(62.5)]) {
      expect(line).not.toMatch(/[—–]/);
      for (const sentence of line.split(/(?<=[.?!])\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(10);
    }
  });
});
