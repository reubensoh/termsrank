import { beforeEach, describe, expect, it, vi } from "vitest";

// Made up readings only. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({ before: null as null | string, answer: "Other", updates: [] as Record<string, unknown>[] }));

vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => true, READINGS_OFF: "off" }));
vi.mock("@/lib/fetch-doc", () => ({ fetchDocument: async () => ({}), countWords: () => 1000, Refused: class extends Error {} }));
vi.mock("@/lib/reading", () => ({
  readDocument: async () => ({
    company: "Sample",
    title: "Terms",
    doc_type: "terms",
    service_kind: "consumer",
    industry: state.answer,
    own_date: null,
    clarity: 50,
    other_docs: [],
    points: [],
    usage: { input_tokens: 0, output_tokens: 0 },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  serverClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "documents" ? { industry: state.before } : null }) }) }),
      update: (v: Record<string, unknown>) => ({
        eq: async () => {
          if (table === "documents") state.updates.push(v);
          return { error: null };
        },
      }),
      upsert: async () => ({ error: null }),
      delete: () => ({ eq: async () => ({ error: null }) }),
      insert: async () => ({ error: null }),
    }),
  }),
}));

const { runReading } = await import("@/lib/run-reading");
const saved = () => state.updates.find((u) => u.status === "done")!;

beforeEach(() => {
  state.updates = [];
  state.answer = "Other";
});

describe("reading a document again", () => {
  it.each(["Government", "Held"])("keeps %s, which only a person moves", async (industry) => {
    state.before = industry;
    await runReading("doc-1", "https://example.com/terms", "pasted text");
    expect(saved().industry).toBe(industry);
  });

  it.each(["Finance", "Gambling"])("takes the reader's answer over %s, which the reader sets", async (before) => {
    state.before = before;
    await runReading("doc-1", "https://example.com/terms", "pasted text");
    expect(saved().industry).toBe("Other");
  });

  it("takes the reader's answer for a new document", async () => {
    state.before = null;
    state.answer = "Shopping";
    await runReading("doc-1", "https://example.com/terms", "pasted text");
    expect(saved().industry).toBe("Shopping");
  });
});
