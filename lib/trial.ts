import { leagueOf } from "./league";
import { NEXT_VALUE, score, type DocType, type Label } from "./questions";

export const TRIAL_AT_ONCE = 6; // documents a click, three at once, as for "Update 6"

type Point = { n: number; label: Label; finding?: string };
export type TrialDoc = { id: string; company: string; title: string; doc_type: string; service_kind: string | null; points: Point[] };
export type Trial = { document_id: string; points: Point[] | null; error: string | null; created_at: string };

// Each tried document's labels now and with the candidate, its score under each set of marks, and its place among the
// tried documents of its own league, now and with the candidate.
export function compare(docs: TrialDoc[], trials: Trial[]) {
  const latest = new Map<string, Trial>();
  for (const t of trials) if (!latest.has(t.document_id) || latest.get(t.document_id)!.created_at < t.created_at) latest.set(t.document_id, t);
  const rows = docs
    .filter((d) => latest.get(d.id)?.points)
    .map((d) => {
      const next = latest.get(d.id)!.points!;
      const type = d.doc_type as DocType;
      const now = score(type, d.points).value;
      const after = score(type, next, NEXT_VALUE).value;
      const marks = score(type, d.points, NEXT_VALUE).value; // the new marks alone, labels unchanged
      const points = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
        const was = d.points.find((p) => p.n === n)?.label ?? "X";
        const will = next.find((p) => p.n === n);
        return { n, was, will: will?.label ?? "X", finding: will?.finding ?? "", moved: was !== (will?.label ?? "X") };
      });
      return { ...d, league: leagueOf({ service_kind: d.service_kind, doc_type: type } as never), now, marks, after, points };
    });
  const place = (key: "now" | "after", row: (typeof rows)[number]) =>
    1 + rows.filter((r) => r.league === row.league && r[key] > row[key]).length;
  const placed = rows.map((r) => ({ ...r, placeNow: place("now", r), placeAfter: place("after", r) }));
  const failed = docs.filter((d) => latest.get(d.id)?.error).map((d) => ({ company: d.company, title: d.title, error: latest.get(d.id)!.error! }));
  return {
    rows: placed,
    failed,
    labelsMoved: placed.reduce((s, r) => s + r.points.filter((p) => p.moved).length, 0),
    labels: placed.length * 8,
    placesMoved: placed.filter((r) => r.placeNow !== r.placeAfter).length,
  };
}
