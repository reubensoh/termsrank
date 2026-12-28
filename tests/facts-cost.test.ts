import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The facts call's cost is kept in reading_log as "facts" (the PO, 28 Dec 2026). No model or database is called: both
// are faked, and the usage figures are made up.
const state = vi.hoisted(() => ({ answer: null as unknown, inserts: [] as { table: string; row: Record<string, unknown> }[], fail: false }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      parse: async () => ({
        stop_reason: state.answer ? "end_turn" : "refusal",
        parsed_output: state.answer,
        usage: { input_tokens: 7, output_tokens: 40, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      }),
    };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({
    from: (table: string) => ({
      insert: async (row: Record<string, unknown>) => {
        if (state.fail) return { error: { message: "violates check constraint" } };
        state.inserts.push({ table, row });
        return { error: null };
      },
    }),
  }),
}));

const { askFacts } = await import("@/lib/region");
const answer = { region: { kind: "everywhere_or_unstated" } };

beforeEach(() => Object.assign(state, { answer: null, inserts: [], fail: false }));

describe("the facts call's cost (28 Dec 2026)", () => {
  it("is kept in reading_log as facts, with every token figure", async () => {
    state.answer = answer;
    await askFacts("Terms.", "doc-1");
    expect(state.inserts).toEqual([
      { table: "reading_log", row: { document_id: "doc-1", why: "facts", input_tokens: 7, output_tokens: 40, cache_write_tokens: 0, cache_read_tokens: 0 } },
    ]);
  });

  it("is kept for a refused call too, which is still paid for", async () => {
    await expect(askFacts("Terms.", "doc-1")).rejects.toThrow("The facts finder returned no answer.");
    expect(state.inserts).toHaveLength(1);
  });

  it("never fails the call when the log refuses the row, as before its migration runs", async () => {
    state.answer = answer;
    state.fail = true;
    await expect(askFacts("Terms.", "doc-1")).resolves.toEqual(answer);
  });

  it("is asked for by both callers, and the database allows the reason", () => {
    expect(readFileSync("lib/run-reading.ts", "utf8")).toContain("askFacts(page.text, documentId)");
    expect(readFileSync("lib/find-facts.ts", "utf8")).toContain("askFacts(text, documentId)");
    expect(readFileSync("supabase/migrations/20261228090000_log_facts_cost.sql", "utf8")).toContain("check (why in ('first', 'again', 'change', 'facts'))");
  });

  it("is not counted as a reading on the numbers page", () => {
    expect(readFileSync("lib/numbers.ts", "utf8")).toContain('.filter((r) => r.why !== "facts").map((r) => r.at)');
  });
});
