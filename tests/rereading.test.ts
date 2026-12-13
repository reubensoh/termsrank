import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up readings only. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({
  before: null as null | string,
  answer: "Other",
  publicBody: false,
  raised: false,
  fail: false,
  calls: [] as { table: string; op: string; value?: unknown }[],
}));

vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => true, READINGS_OFF: "off" }));
vi.mock("@/lib/fetch-doc", () => ({ fetchDocument: async () => ({}), countWords: () => 1000, Refused: class extends Error {} }));
vi.mock("@/lib/reading", () => ({
  readDocument: async () => {
    if (state.fail) throw new Error("the model did not answer");
    return {
      company: "Sample",
      title: "Terms",
      doc_type: "terms",
      service_kind: "consumer",
      industry: state.answer,
      public_body: state.publicBody,
      own_date: null,
      clarity: 50,
      other_docs: [],
      recourse: { beyondService: false, bindsOthers: state.raised, reachOther: "silent", injuryDeath: "silent", limits: [], quotes: [] },
      raised: state.raised,
      points: [6, 7].map((n) => ({ n, label: "R", finding: "", quotes: [] })),
      usage: { input_tokens: 0, output_tokens: 0 },
    };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "documents" ? { industry: state.before } : null }) }) }),
      update: (value: Record<string, unknown>) => ({
        eq: async () => {
          state.calls.push({ table, op: "update", value });
          return { error: null };
        },
      }),
      upsert: async () => ({ error: null }),
      delete: () => ({
        eq: async () => {
          state.calls.push({ table, op: "delete" });
          return { error: null };
        },
      }),
      insert: async (value: unknown) => {
        state.calls.push({ table, op: "insert", value });
        return { error: null };
      },
    }),
  }),
}));

const { runReading } = await import("@/lib/run-reading");
const updates = () => state.calls.filter((c) => c.table === "documents" && c.op === "update").map((c) => c.value as Record<string, unknown>);
const saved = () => updates().find((u) => u.status === "done")!;
const read = () => runReading("doc-1", "https://shop.test/terms", "pasted text");

beforeEach(() => {
  Object.assign(state, { before: null, answer: "Other", publicBody: false, raised: false, fail: false, calls: [] });
});

describe("reading a document again", () => {
  it.each(["Government", "Held"])("keeps %s, which only a person moves", async (industry) => {
    state.before = industry;
    state.publicBody = true;
    await read();
    expect(saved().industry).toBe(industry);
  });

  it.each(["Finance", "Gambling"])("takes the reader's answer over %s, which the reader sets", async (before) => {
    state.before = before;
    await read();
    expect(saved().industry).toBe("Other");
  });
});

describe("a public body's own document", () => {
  it("is Held, and the reader's industry is never stored", async () => {
    state.publicBody = true;
    state.answer = "Gambling";
    await read();
    for (const u of updates()) if ("industry" in u) expect(u.industry).toBe("Held");
  });

  it("is Held before any new point is written", async () => {
    state.publicBody = true;
    await read();
    const firstHeld = state.calls.findIndex((c) => c.op === "update" && (c.value as { industry?: string }).industry === "Held");
    const firstPoints = state.calls.findIndex((c) => c.table === "points");
    expect(firstHeld).toBeGreaterThanOrEqual(0);
    expect(firstHeld).toBeLessThan(firstPoints);
  });
});

describe("the recourse marker", () => {
  it("is set on point 7 alone, when the rule set its label", async () => {
    state.raised = true;
    await read();
    const rows = state.calls.find((c) => c.table === "points" && c.op === "insert")!.value as { n: number; raised_by_rule: boolean }[];
    expect(rows.map((r) => [r.n, r.raised_by_rule])).toEqual([
      [6, false],
      [7, true],
    ]);
    expect(updates().find((u) => "recourse" in u)?.recourse).toMatchObject({ bindsOthers: true });
  });
});

describe("a re-read of a finished document", () => {
  it("keeps it on show while it is read", async () => {
    await runReading("doc-1", "https://shop.test/terms", "stored text", { again: true });
    expect(updates().some((u) => u.status === "reading")).toBe(false);
  });

  it("leaves the old reading as it was when it fails, and says so to the caller", async () => {
    state.fail = true;
    await expect(runReading("doc-1", "https://shop.test/terms", "stored text", { again: true })).rejects.toThrow("did not answer");
    expect(state.calls.filter((c) => c.table === "points")).toEqual([]);
    expect(updates().some((u) => u.status === "failed")).toBe(false);
  });

  it("still marks a first reading as failed", async () => {
    state.fail = true;
    await read();
    expect(updates().some((u) => u.status === "failed")).toBe(true);
  });
});
