import { beforeEach, describe, expect, it, vi } from "vitest";
import { olderReadings } from "@/lib/older";

// Made up rows and .test hosts only. Nothing is fetched and no model is called.
class Redirect extends Error {
  constructor(public to: string) {
    super(to);
  }
}
const state = vi.hoisted(() => ({
  viewer: null as null | { id: string; isAdmin: boolean },
  on: true,
  docs: [] as Record<string, unknown>[],
  texts: [] as { document_id: string; body: string }[],
  jobs: [] as (() => Promise<unknown>)[],
  runs: [] as unknown[][],
  failFor: "" as string,
  updates: [] as [Record<string, unknown>, string | string[]][],
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Redirect(to); } }));
vi.mock("next/server", () => ({ after: (f: () => Promise<unknown>) => state.jobs.push(f) }));
vi.mock("@/lib/readings-switch", () => ({ readingsOn: () => state.on, READINGS_OFF: "off" }));
vi.mock("@/lib/versions", () => ({ PROMPT_VERSION: "event-5", MODEL: "test" }));
vi.mock("@/lib/run-reading", () => ({
  runReading: async (...a: unknown[]) => {
    state.runs.push(a);
    if (a[0] === state.failFor) throw new Error("boom");
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    from: (table: string) => ({
      select: (cols: string) => {
        if (table === "documents") return Promise.resolve({ data: state.docs });
        return {
          in: async (_c: string, ids: string[]) => ({
            data: state.texts.filter((t) => ids.includes(t.document_id)).map((t) => (cols.includes("body") ? t : { document_id: t.document_id })),
          }),
        };
      },
      update: (value: Record<string, unknown>) => ({
        eq: async (_c: string, id: string) => (state.updates.push([value, id]), { error: null }),
        in: async (_c: string, ids: string[]) => (state.updates.push([value, ids]), { error: null }),
      }),
    }),
  }),
}));

const { readOlder } = await import("@/app/actions");
const landing = async (p: Promise<unknown>) => p.then(() => "none", (e) => (e instanceof Redirect ? e.to : Promise.reject(e)));
const row = (id: string, more: Record<string, unknown> = {}) => ({ id, url: `https://${id}.test/terms`, status: "done", prompt_version: "event-4", awaiting_check: false, ...more });

beforeEach(() => {
  Object.assign(state, { viewer: { id: "admin", isAdmin: true }, on: true, docs: [], texts: [], jobs: [], runs: [], failFor: "", updates: [] });
});

describe("which documents are read again after the questions change", () => {
  it("finished ones under an older prompt only; never Telegram, never a tester's text waiting for an admin", () => {
    const docs = [
      row("a"),
      row("b", { prompt_version: "event-5" }),
      row("c", { status: "failed" }),
      row("d", { awaiting_check: true }),
      { ...row("e"), url: "https://telegram.org/tos" },
      row("f", { prompt_version: null }),
      row("g", { reading_started_at: new Date().toISOString() }),
      row("h", { reading_started_at: "2026-01-01T00:00:00Z" }),
    ];
    expect(olderReadings(docs, "event-5").map((d) => d.id)).toEqual(["a", "f", "h"]);
  });
});

describe("reading older documents again", () => {
  it("is for admins only, and only while readings are on", async () => {
    state.viewer = { id: "tester", isAdmin: false };
    expect(await landing(readOlder())).toBe("/");
    state.viewer = { id: "admin", isAdmin: true };
    state.on = false;
    expect(await landing(readOlder())).toBe("/admin?problem=off");
    expect(state.jobs).toEqual([]);
  });

  it("reads six at a time from the text we hold, keeping the old reading on show, and skips one with no text", async () => {
    state.docs = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => row(id));
    state.texts = ["b", "c", "d", "e", "f", "g", "h"].map((id) => ({ document_id: id, body: `Text of ${id}.` }));
    expect(await landing(readOlder())).toBe("/admin?queued=6");
    await state.jobs[0]();
    expect(state.runs).toEqual(["b", "c", "d", "e", "f", "g"].map((id) => [id, `https://${id}.test/terms`, `Text of ${id}.`, { again: true }]));
    // Marked before the reading starts, so the page says so and a second press skips them.
    expect(state.updates[0]).toEqual([{ reading_started_at: expect.any(String) }, ["b", "c", "d", "e", "f", "g"]]);
  });

  it("notes a failure beside the document and carries on with the rest", async () => {
    state.docs = [row("a"), row("b")];
    state.texts = [{ document_id: "a", body: "A." }, { document_id: "b", body: "B." }];
    state.failFor = "a";
    await landing(readOlder());
    await state.jobs[0]();
    expect(state.runs.map((r) => r[0])).toEqual(["a", "b"]);
    expect(state.updates.filter(([u]) => "error" in u)).toEqual([[{ error: "Read again failed. Try again later." }, "a"]]);
  });

  it("says when there is nothing left to read", async () => {
    state.docs = [row("a", { prompt_version: "event-5" })];
    expect(await landing(readOlder())).toBe("/admin?queued=0");
    expect(state.jobs).toEqual([]);
  });
});
