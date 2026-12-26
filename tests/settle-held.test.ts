import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { payload, planHeld, SETTLE_EXPECTED, type HeldDoc, type HeldTrial } from "@/lib/settle-held";
import type { Label } from "@/lib/questions";

// Made up documents and readings only.
const V = "event-10";
const READ = "2026-12-20T00:00:00Z";
const IN = (s: number) => new Date(Date.parse("2026-12-25T03:40:00Z") + s * 1000).toISOString();
const pts = (labels: string, tag = "live", raised7 = false) =>
  labels.split(" ").map((l, i) => ({
    n: i + 1,
    label: l as Label,
    finding: l === "X" ? "" : `It says ${tag} ${i + 1}.`,
    quotes: l === "X" ? [] : [{ text: `Made up words ${tag} ${i + 1}.`, section: "1" }],
    ...(i === 6 ? { raised_by_rule: raised7 } : {}),
  }));
const doc = (id: string, labels: string, over: Partial<HeldDoc> = {}): HeldDoc => ({
  id,
  company: `Company ${id}`,
  title: "Terms",
  doc_type: "terms",
  model: "claude-opus-5-5",
  prompt_version: V,
  read_at: READ,
  points: pts(labels),
  ...over,
});
let tid = 0;
const trial = (document_id: string, labels: string, over: Partial<HeldTrial> = {}): HeldTrial => ({
  id: `t${++tid}`,
  document_id,
  model: "claude-opus-5-5",
  version: V,
  points: pts(labels, `trial${tid}`),
  error: null,
  created_at: IN(tid),
  ...over,
});
const SAME = "C C C C C C C C";

describe("settling the earlier readings (the PO, 25 Dec 2026)", () => {
  it("takes the label two of three readings share, keeping the live finding wherever live agrees", () => {
    const d = doc("a", "C C C C C C C C");
    const plan = planHeld([d], [trial("a", "N C C C C C C C"), trial("a", "C N C C C C C C")], V);
    const p = plan.docs[0];
    expect(p.changes).toEqual([]);
    expect(p.points[0].finding).toBe("It says live 1.");
    expect(p.points[1].finding).toBe("It says live 2.");
  });

  it("takes the finding and quotes from a held reading when live is the odd one out", () => {
    const plan = planHeld([doc("a", "R C C C C C C C")], [trial("a", "N C C C C C C C"), trial("a", "N C C C C C C C")], V);
    const p = plan.docs[0];
    expect(p.changes).toEqual([{ n: 1, from: "R", to: "N" }]);
    expect(p.points[0].finding).toMatch(/^It says trial\d+ 1\.$/);
    expect(p.scoreFrom).not.toBe(p.scoreTo);
  });

  it("leaves a point unsteady, with no finding or quote, where all three differ", () => {
    const plan = planHeld([doc("a", "C C C C C C C C")], [trial("a", "N C C C C C C C"), trial("a", "R C C C C C C C")], V);
    expect(plan.docs[0].points[0]).toMatchObject({ label: "U", finding: "", quotes: [] });
    expect(plan.totals.unsteady).toBe(1);
  });

  it("keeps point 7's rule flag from the live reading", () => {
    const d = doc("a", SAME, { points: pts("C C C C C C R C", "live", true) });
    const plan = planHeld([d], [trial("a", "C C C C C C R C"), trial("a", "C C C C C C R C")], V);
    expect(plan.docs[0].points[6].raised_by_rule).toBe(true);
  });

  it("stops when point 7 would take R from a held reading", () => {
    const plan = planHeld([doc("a", "C C C C C C N C")], [trial("a", "C C C C C C R C"), trial("a", "C C C C C C R C")], V);
    expect(plan.docs[0].problems).toContain("Point 7 would take R from a held reading.");
    expect(plan.ok).toBe(false);
  });

  it("stops when a label would show without a confirmed quote", () => {
    const t = trial("a", "N C C C C C C C");
    t.points![0].quotes = [];
    const plan = planHeld([doc("a", "R C C C C C C C")], [t, trial("a", "N C C C C C C C")], V);
    expect(plan.docs[0].problems).toContain("Point 1 has no confirmed quote.");
  });

  it("uses only the two held readings: the live reader, the live instructions, the audit's hour, no failures", () => {
    const plan = planHeld(
      [doc("a", SAME)],
      [
        trial("a", SAME),
        trial("a", SAME),
        trial("a", SAME, { model: "claude-sonnet-5-5" }),
        trial("a", SAME, { version: "event-9" }),
        trial("a", SAME, { created_at: "2026-12-24T03:40:00Z" }),
        trial("a", SAME, { error: "The trial reading failed.", points: null }),
      ],
      V,
    );
    expect(plan.docs[0].trials).toHaveLength(2);
    expect(plan.docs[0].problems).toEqual([]);
  });

  it("stops for a document read again after its held readings, or with three of them", () => {
    const plan = planHeld(
      [doc("a", SAME, { read_at: "2026-12-25T05:00:00Z" }), doc("b", SAME)],
      [trial("a", SAME), trial("a", SAME), trial("b", SAME), trial("b", SAME), trial("b", SAME)],
      V,
    );
    expect(plan.docs[0].problems).toContain("It was read again after the held readings.");
    expect(plan.docs[1].problems).toContain("It has 3 held readings, not 2.");
  });

  it("leaves out documents with no held readings, such as one read twice already", () => {
    const plan = planHeld([doc("a", SAME), doc("new", SAME)], [trial("a", SAME), trial("a", SAME)], V);
    expect(plan.docs.map((d) => d.id)).toEqual(["a"]);
  });

  it("stops unless the totals match the audit exactly", () => {
    const plan = planHeld([doc("a", SAME)], [trial("a", SAME), trial("a", SAME)], V);
    expect(plan.ok).toBe(false);
    expect(plan.problems).toContain("The plan has 1 documents, not 89.");
  });

  it("goes ahead only when it matches the audit: 89 documents, 21 labels, 1 unsteady, 17 scores", () => {
    expect(SETTLE_EXPECTED).toEqual({ documents: 89, labels: 21, unsteady: 1, scores: 17 });
    const docs: HeldDoc[] = [];
    const trials: HeldTrial[] = [];
    for (let i = 0; i < 89; i++) {
      const id = `d${String(i).padStart(2, "0")}`;
      docs.push(doc(id, SAME));
      // 16 documents with one label that moves; one with four that move and one unsteady point; 72 unchanged.
      const t = i < 16 ? "N C C C C C C C" : i === 16 ? "N N N C N N C C" : SAME;
      const u = i === 16 ? "N R N C N N C C" : t;
      trials.push(trial(id, t), trial(id, u));
    }
    const plan = planHeld(docs, trials, V);
    expect(plan.totals).toEqual({ documents: 89, labels: 21, unsteady: 1, scores: 17 });
    expect(plan.ok).toBe(true);
    const sent = payload(plan)[0];
    expect(sent.before).toBe(SAME);
    expect(sent.trials).toHaveLength(2);
    expect(sent.points).toHaveLength(8);
  });
});

describe("the database side of settling", () => {
  const sql = readFileSync("supabase/migrations/20261226090000_settle_held.sql", "utf8");
  it("writes every document or none, once, and keeps all three readings", () => {
    expect(sql).toMatch(/^begin;/m);
    expect(sql).toMatch(/^commit;/m);
    expect(sql).toContain("The held readings were settled already.");
    expect(sql).toContain("for update");
    expect(sql).toContain("changed after the plan was printed");
    expect(sql).toMatch(/'earlier', doc\.model/);
    expect(sql).toMatch(/'trial', coalesce\(r\.model/);
    expect(sql).toContain("r.created_at > doc.read_at");
  });
  it("refuses unless all three readings read the same stored text with event-10", () => {
    expect(sql).toContain("doc.text_hash is null or doc.text_hash <> hash");
    expect(sql).toContain("doc.prompt_version is distinct from 'event-10'");
    expect(sql).toContain("r.version = 'event-10'");
  });
  it("is the server's alone, and the kept readings stay closed to the public", () => {
    expect(sql).toContain("revoke execute on function public.settle_held(jsonb) from public, anon, authenticated;");
    expect(sql).toContain("revoke execute on function public.held_settled() from public, anon, authenticated;");
    expect(sql).toContain("reading_draws is open to the public");
  });
  it("is run by an admin only, and only when the plan matches", () => {
    const src = readFileSync("app/actions.ts", "utf8");
    const fn = src.slice(src.indexOf("export async function settleHeld"));
    expect(fn).toMatch(/isAdmin\) redirect\("\/"\)/);
    expect(fn.indexOf("if (!plan.ok)")).toBeLessThan(fn.indexOf('rpc("settle_held"'));
    expect(fn.indexOf("if (settled)")).toBeLessThan(fn.indexOf('rpc("settle_held"'));
  });
});

describe("a score that falls exactly on a half (26 Dec 2026)", () => {
  it("always rounds up, so one exact value never shows two ways", async () => {
    const { score } = await import("@/lib/questions");
    const terms = (labels: string) => labels.split(" ").map((label, i) => ({ n: i + 1, label: label as Label }));
    // 1.30 over 8 points is 16.25; 2.10 over 8 is 26.25. Before, the first showed 16.2 and the second 26.3.
    expect(score("terms", terms("X N N N R R R R")).value).toBe(16.3);
    expect(score("terms", terms("X CC CC N R R R R")).value).toBe(26.3);
  });
});
