import type { Label } from "./questions";

// Reading twice (the PO, 25 Dec 2026, with counsel's conditions). Each document is read at least twice. A label shows
// only where two readings agree. Where the first two differ on any point, a third reading is made, and a label two
// of the three share shows. Where all three differ, the point is unsteady: it shows no label and is not scored.
// The finding and quotes shown always come from a reading that gave the label shown, never from the odd one out.
type Quote = { text: string; section: string };
export type ReadPoint = { n: number; label: Label; finding: string; quotes: Quote[] };
export type Settled = ReadPoint & { from: number | null };

const at = (points: ReadPoint[], n: number) => points.find((p) => p.n === n) ?? { n, label: "X" as const, finding: "", quotes: [] };

// The points where two readings give different labels.
export const splits = (a: ReadPoint[], b: ReadPoint[]) => [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => at(a, n).label !== at(b, n).label);

export function settle(readings: ReadPoint[][]): Settled[] {
  if (readings.length < 2) throw new Error("A reading needs at least two readings to settle.");
  if (readings.length === 2 && splits(readings[0], readings[1]).length) throw new Error("Two readings differ: a third is needed.");
  return [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const labels = readings.map((r) => at(r, n).label);
    const shared = labels.find((l) => labels.filter((x) => x === l).length >= 2);
    if (!shared) return { n, label: "U" as const, finding: "", quotes: [], from: null };
    const from = labels.indexOf(shared);
    return { ...at(readings[from], n), from };
  });
}
