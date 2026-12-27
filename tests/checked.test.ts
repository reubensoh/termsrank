import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BANNER, checkLine, METHOD_CHECK } from "@/lib/copy";

// Made up documents only. Nothing is fetched and no model is called.
const state = vi.hoisted(() => ({
  doc: {} as Record<string, unknown> | null,
  updates: [] as { value: Record<string, unknown>; eqs: [string, unknown][] }[],
  viewer: { id: "admin-1", isAdmin: true } as null | { id: string; isAdmin: boolean },
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw Object.assign(new Error("redirect"), { to }); } }));
vi.mock("@/lib/supabase/server", () => ({
  getViewer: async () => state.viewer,
  serverClient: () => ({
    from: () => ({
      select: () => {
        const q = { eq: () => q, maybeSingle: async () => ({ data: state.doc }) };
        return q;
      },
      update: (value: Record<string, unknown>) => {
        const entry = { value, eqs: [] as [string, unknown][] };
        state.updates.push(entry);
        const q = { eq: (c: string, v: unknown) => (entry.eqs.push([c, v]), q), then: (ok: (v: unknown) => void) => ok({ error: null }) };
        return q;
      },
    }),
  }),
}));

const { markChecked, removeCheck } = await import("@/app/actions");
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const landing = (p: Promise<unknown>) => p.then(() => "none", (e: { to?: string }) => e.to ?? String(e));
const READ = "2026-12-21T10:00:00Z";

beforeEach(() => {
  Object.assign(state, { doc: { status: "done", read_at: READ, prompt_version: "event-8" }, updates: [], viewer: { id: "admin-1", isAdmin: true } });
});

describe("a person's check of a reading (21 Dec 2026)", () => {
  it("records who and which reading, only when the person ticks what they attest to", async () => {
    expect(await landing(markChecked(form({ id: "d1", attest: "yes" })))).toBe("/admin");
    const u = state.updates[0];
    expect(u.value).toMatchObject({ checked_by: "admin-1", checked_by_name: null, checked_read_at: READ, checked_prompt: "event-8" });
    expect(u.value.checked_at).toEqual(expect.any(String));
    // Only the reading the person looked at: a reading that changed meanwhile is not marked.
    expect(u.eqs).toEqual([["id", "d1"], ["read_at", READ]]);
  });

  it("is never recorded without the ticked line", async () => {
    expect(await landing(markChecked(form({ id: "d1" })))).toBe("/admin?problem=attest");
    expect(state.updates).toEqual([]);
  });

  it("keeps the name of someone who checked outside admin", async () => {
    await landing(markChecked(form({ id: "d1", attest: "yes", name: "  Sam   Sample " })));
    expect(state.updates[0].value).toMatchObject({ checked_by: "admin-1", checked_by_name: "Sam Sample" });
  });

  it("is for admins only, and never for an unfinished reading", async () => {
    state.viewer = { id: "t", isAdmin: false };
    expect(await landing(markChecked(form({ id: "d1", attest: "yes" })))).toBe("/");
    expect(await landing(removeCheck(form({ id: "d1" })))).toBe("/");
    state.viewer = { id: "admin-1", isAdmin: true };
    state.doc = { status: "failed", read_at: null };
    expect(await landing(markChecked(form({ id: "d1", attest: "yes" })))).toBe("/admin?problem=save");
    expect(state.updates).toEqual([]);
  });

  it("can be taken back", async () => {
    await landing(removeCheck(form({ id: "d1" })));
    expect(state.updates[0].value).toEqual({ checked_at: null, checked_by: null, checked_by_name: null, checked_read_at: null, checked_prompt: null });
  });

  it("clears itself in the database on a new reading or any change to its findings", () => {
    const sql = readFileSync("supabase/migrations/20261221130000_checked.sql", "utf8");
    expect(sql).toContain("if new.read_at is distinct from old.read_at or new.prompt_version is distinct from old.prompt_version then");
    expect(sql).toContain("create trigger clear_check_on_points after insert or update or delete on public.points");
    // Only the day is public.
    expect(sql).toContain("parent_quote, parent_kind, checked_at)");
    expect(sql).toContain("foreach c in array array['checked_by', 'checked_by_name', 'checked_read_at', 'checked_prompt'] loop");
  });

  it("never changes a mark, a place or the order: no score or ranking code reads it", () => {
    for (const f of ["lib/questions.ts", "lib/league.ts", "lib/parents.ts"]) expect(readFileSync(f, "utf8")).not.toContain("checked_at");
  });
});

describe("the words about checks (21 Dec 2026)", () => {
  // The banner is back, signed by the PO, 28 Dec 2026, in place of a line on each unchecked reading. It names the
  // readings and says AI makes them; "us", never "a person"; an unchecked card carries no check line at all.
  it("say each reading's state, never who checked, and never the words ruled out", () => {
    expect(BANNER).toBe("Our readings are made by AI.");
    expect(checkLine(null)).toBeNull();
    expect(checkLine("21 December 2026")).toBe("Checked by us on 21 December 2026.");
    const all = [BANNER, checkLine("1 May 2027"), ...METHOD_CHECK].join(" ");
    expect(all).not.toMatch(/\b(verified|approved|certified|accurate|expert|reviewed|lawyer|legal team|yet|person|with AI|powered|assisted)\b/i);
  });

  it("show the banner at the top of every page, in the page itself", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toMatch(/<body>\s*<div className="banner">\{BANNER\}<\/div>/);
  });

  it("explain a check on the method page, where the old line was", async () => {
    const { default: Method } = await import("@/app/method/page");
    const html = renderToStaticMarkup(Method()).replace(/&#x27;/g, "'");
    expect(html).toContain(METHOD_CHECK.map((l) => `<p>${l}</p>`).join(""));
    // 25 Dec 2026: the page never says a person checks every reading.
    expect(METHOD_CHECK).toEqual(["A reading says whether we checked it.", "A check compares every finding with the document.", "A check covers the findings, not the marks."]);
    expect(html).not.toContain("A person compares every finding");
    expect(html).not.toContain("No person has checked these readings yet.");
  });
});
