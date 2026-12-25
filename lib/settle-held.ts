import { score, type DocType, type Label } from "./questions";
import { settle, type ReadPoint } from "./settle";
import { LIVE_READER } from "./readers";

// Settling the documents read before reading twice (the PO, 25 Dec 2026). Each was read live
// once, and read twice more by the same reader with the same instructions on the admin trial page, from the same text,
// on 25 Dec 2026 between 11:37 and 12:26 Singapore time. The three readings settle each point by the rule every new
// reading follows: a label two readings share shows, and where all three differ the point is unsteady. No new reading
// is made. The live reading is put first, so wherever it is in the agreeing pair its finding and quotes stay on show.
//
// The conditions set on 25 Dec 2026: the plan is printed before anything is written, and the action stops if it differs in any way
// from the changes worked out in the audit. Any labelled point without a confirmed quote stops it too.
export const HELD_FROM = "2026-12-25T03:30:00Z";
export const HELD_TO = "2026-12-25T04:30:00Z";
export const SETTLE_EXPECTED = { documents: 89, labels: 21, unsteady: 1, scores: 17 } as const;

type Quote = { text: string; section: string };
type LivePoint = ReadPoint & { raised_by_rule?: boolean };
export type HeldDoc = {
  id: string;
  company: string;
  title: string;
  doc_type: string;
  model: string | null;
  prompt_version: string | null;
  read_at: string | null;
  points: LivePoint[];
};
export type HeldTrial = { id: string; document_id: string; model: string | null; version: string; points: ReadPoint[] | null; error: string | null; created_at: string };

export type Change = { n: number; from: Label; to: Label };
export type DocPlan = {
  id: string;
  name: string;
  before: string; // the eight live labels, in order, as the database must still hold them when the plan is written
  trials: string[];
  changes: Change[];
  scoreFrom: number;
  scoreTo: number;
  points: { n: number; label: Label; finding: string; quotes: Quote[]; raised_by_rule: boolean }[];
  problems: string[];
};
export type Plan = { docs: DocPlan[]; totals: { documents: number; labels: number; unsteady: number; scores: number }; problems: string[]; ok: boolean };

const ALL = [1, 2, 3, 4, 5, 6, 7, 8];
const at = (points: ReadPoint[], n: number) => points.find((p) => p.n === n);

export function planHeld(docs: HeldDoc[], trials: HeldTrial[], version: string): Plan {
  const when = (s: string) => Date.parse(s);
  const held = trials.filter((t) => when(t.created_at) >= when(HELD_FROM) && when(t.created_at) < when(HELD_TO) && t.version === version && (t.model || LIVE_READER) === LIVE_READER && !t.error);
  const byDoc = new Map<string, HeldTrial[]>();
  for (const t of held) byDoc.set(t.document_id, [...(byDoc.get(t.document_id) ?? []), t]);
  const problems: string[] = [];
  const known = new Set(docs.map((d) => d.id));
  for (const id of byDoc.keys()) if (!known.has(id)) problems.push(`A held reading belongs to a document that is no longer read with ${version}.`);

  const plans = docs
    .filter((d) => byDoc.has(d.id))
    .map((d): DocPlan => {
      const name = `${d.company}, ${d.title}`;
      const two = (byDoc.get(d.id) ?? []).sort((a, b) => when(a.created_at) - when(b.created_at));
      const wrong: string[] = [];
      if (two.length !== 2) wrong.push(`It has ${two.length} held readings, not 2.`);
      if ((d.model || LIVE_READER) !== LIVE_READER || d.prompt_version !== version) wrong.push("Its live reading was made by another reader or other instructions.");
      if (!d.read_at || two.some((t) => when(t.created_at) <= when(d.read_at!))) wrong.push("It was read again after the held readings.");
      if (ALL.some((n) => !at(d.points, n)) || two.some((t) => ALL.some((n) => !at(t.points ?? [], n)))) wrong.push("A reading is missing a point.");
      const before = ALL.map((n) => at(d.points, n)?.label ?? "-").join(" ");
      if (wrong.length) return { id: d.id, name, before, trials: two.map((t) => t.id), changes: [], scoreFrom: 0, scoreTo: 0, points: [], problems: wrong };

      const live: LivePoint[] = ALL.map((n) => d.points.find((p) => p.n === n)!);
      const settled = settle([live, ...two.map((t) => t.points!)]);
      const points = settled.map((p) => {
        // Point 7's recourse rule: whether it raised the label is kept with the live reading only. A held reading's R
        // on point 7 cannot say, so it stops the plan (the audit has none).
        if (p.n === 7 && p.from !== 0 && p.label === "R") wrong.push("Point 7 would take R from a held reading.");
        // A label rests on a confirmed quote. The quote check makes that so in every
        // reading; this checks it again, and a point without one is read afresh instead.
        if (p.label !== "X" && p.label !== "U" && !p.quotes.length) wrong.push(`Point ${p.n} has no confirmed quote.`);
        return { n: p.n, label: p.label, finding: p.finding, quotes: p.quotes as Quote[], raised_by_rule: p.n === 7 && p.from === 0 && !!live[6].raised_by_rule };
      });
      const changes = settled.filter((p) => p.label !== live[p.n - 1].label).map((p) => ({ n: p.n, from: live[p.n - 1].label, to: p.label }));
      const type = d.doc_type as DocType;
      return {
        id: d.id,
        name,
        before,
        trials: two.map((t) => t.id),
        changes,
        scoreFrom: score(type, live).value,
        scoreTo: score(type, points).value,
        points,
        problems: wrong,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB"));

  const totals = {
    documents: plans.length,
    labels: plans.reduce((s, p) => s + p.changes.length, 0),
    unsteady: plans.reduce((s, p) => s + p.changes.filter((c) => c.to === "U").length, 0),
    scores: plans.filter((p) => p.scoreFrom !== p.scoreTo).length,
  };
  for (const k of Object.keys(SETTLE_EXPECTED) as (keyof typeof SETTLE_EXPECTED)[])
    if (totals[k] !== SETTLE_EXPECTED[k]) problems.push(`The plan has ${totals[k]} ${k}, not ${SETTLE_EXPECTED[k]}.`);
  const ok = !problems.length && plans.every((p) => !p.problems.length);
  return { docs: plans, totals, problems, ok };
}

// What the database function needs: the labels it must still find, the held readings to keep, and the settled points.
export const payload = (plan: Plan) => plan.docs.map((d) => ({ id: d.id, before: d.before, trials: d.trials, points: d.points }));

type Db = ReturnType<typeof import("./supabase/server").serverClient>;

// The live readings and the held ones, as the plan needs them. Admins only: these rows are never shown to the public.
export async function loadHeld(db: Db, version: string) {
  const [{ data: docs }, { data: trials }, { data: ran, error: notReady }] = await Promise.all([
    db
      .from("documents")
      .select("id, company, title, doc_type, model, prompt_version, read_at, points(n, label, finding, quotes, raised_by_rule)")
      .eq("status", "done")
      .eq("prompt_version", version),
    db
      .from("reader_trials")
      .select("id, document_id, model, version, points, error, created_at")
      .eq("version", version)
      .gte("created_at", HELD_FROM)
      .lt("created_at", HELD_TO),
    // Only whether the settling has run: the site never reads the kept readings themselves.
    db.rpc("held_settled"),
  ]);
  return { plan: planHeld((docs ?? []) as HeldDoc[], (trials ?? []) as HeldTrial[], version), settled: ran === true, ready: !notReady };
}
