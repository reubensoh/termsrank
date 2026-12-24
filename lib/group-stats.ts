import { MIN_FOR_MEDIAN, medianOf } from "./league";

// Scores by group for the admin numbers page (the PO, 24 Dec 2026): by table, by country and by industry, and how each
// median has moved. Small groups say little, so the figures follow three rules:
// - under SHOW_AT documents, only the count shows (the same 5 the tables use for a median);
// - from SHOW_AT, the median and the average show;
// - from COMPARE_AT, the median's 95% range shows, and only these groups are put in order against each other.
// The range is the exact, distribution-free interval for a median: the k-th smallest to the k-th largest score, with
// k chosen from the binomial distribution so the range holds the true median at least 95 times in 100. It assumes
// nothing about how scores are spread. Where two ranges overlap, the gap between the medians may be chance.
export const SHOW_AT = MIN_FOR_MEDIAN;
export const COMPARE_AT = 10;

// The largest k such that P(X < k) <= 2.5%, for X ~ Binomial(n, 1/2). The range is then sorted[k-1] to sorted[n-k].
export function medianRangeRank(n: number): number {
  let k = 0;
  let below = 0; // P(X <= k - 1)
  let term = Math.pow(0.5, n); // P(X = 0)
  for (let x = 0; x < n; x++) {
    if (below + term > 0.025) break;
    below += term;
    k = x + 1;
    term = (term * (n - x)) / (x + 1);
  }
  return Math.max(k, 1);
}

export function medianRange(scores: number[]): [number, number] | null {
  if (scores.length < COMPARE_AT) return null;
  const sorted = [...scores].sort((a, b) => a - b);
  const k = medianRangeRank(sorted.length);
  return [sorted[k - 1], sorted[sorted.length - k]];
}

const round1 = (x: number) => Math.round(x * 10) / 10;

export type GroupRow = { document_id: string; score: number; version: string | null; doc_type: string };

export type GroupStat = {
  name: string;
  n: number;
  terms: number;
  privacy: number;
  median: number | null;
  average: number | null;
  range: [number, number] | null;
  // The median's move since the day compared with: null when either day has too few, or the group is new.
  change: number | null;
  // Set when the instructions differ between the two days, or within one: a move may then be the method's, not the
  // documents', so no change is shown.
  methodChanged: boolean;
};

// The instructions behind a document's score on each day. A move may be the method's, not the document's, when any
// document in the group was read with other instructions on one day than on the other. Days compared are only days
// whose rows say which instructions made them (the loader picks them), so an unknown version never passes as the same.
export function sameMethod(then: GroupRow[], now: GroupRow[]): boolean {
  const before = new Map(then.map((r) => [r.document_id, r.version]));
  return now.every((r) => !before.has(r.document_id) || before.get(r.document_id) === r.version);
}

// One document may belong to more than one group, such as terms that name two countries.
export function groupStats(now: GroupRow[], then: GroupRow[] | null, groupsOf: (documentId: string) => string[]): GroupStat[] {
  const split = (rows: GroupRow[]) => {
    const out = new Map<string, GroupRow[]>();
    for (const r of rows) for (const g of groupsOf(r.document_id)) out.set(g, [...(out.get(g) ?? []), r]);
    return out;
  };
  const nowBy = split(now);
  const thenBy = then ? split(then) : new Map<string, GroupRow[]>();
  const stats = [...nowBy].map(([name, rows]): GroupStat => {
    const scores = rows.map((r) => r.score);
    const shown = rows.length >= SHOW_AT;
    const before = thenBy.get(name) ?? [];
    const comparable = shown && before.length >= SHOW_AT;
    const methodChanged = comparable && !sameMethod(before, rows);
    return {
      name,
      n: rows.length,
      terms: rows.filter((r) => r.doc_type === "terms").length,
      privacy: rows.filter((r) => r.doc_type === "privacy").length,
      median: shown ? round1(medianOf(scores)) : null,
      average: shown ? round1(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      range: medianRange(scores),
      change: comparable && !methodChanged ? round1(medianOf(scores) - medianOf(before.map((r) => r.score))) : null,
      methodChanged,
    };
  });
  // Groups large enough to compare come first, highest median first; then those shown but not compared; then the rest,
  // largest first. Ties go by name.
  const tier = (s: GroupStat) => (s.n >= COMPARE_AT ? 0 : s.n >= SHOW_AT ? 1 : 2);
  return stats.sort(
    (a, b) => tier(a) - tier(b) || (b.median ?? -1) - (a.median ?? -1) || b.n - a.n || a.name.localeCompare(b.name, "en-GB"),
  );
}
