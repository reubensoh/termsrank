// Scores show to one decimal. Every figure made from scores (a median, an average, a change) is counted in whole
// tenths, so a figure that falls exactly on a half always rounds up, as a score does (26 Dec 2026). In fractions of one,
// the same half can land just under or just over in the computer's arithmetic, and round either way.

export const tenths = (x: number) => Math.round(x * 10);

// Whole tenths, divided and rounded to one decimal. The division of two whole numbers lands exactly on a half when the
// true figure does, so Math.round sends it up.
const toOne = (wholeTenths: number, by: number) => Math.round(wholeTenths / by) / 10;

export function medianScore(list: number[]): number {
  if (!list.length) return 0;
  const t = list.map(tenths).sort((a, b) => a - b);
  const mid = Math.floor(t.length / 2);
  return t.length % 2 ? t[mid] / 10 : toOne(t[mid - 1] + t[mid], 2);
}

export function meanScore(list: number[]): number {
  return list.length ? toOne(list.reduce((s, x) => s + tenths(x), 0), list.length) : 0;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

// The average of several groups' averages, each group counting once. Worked on one common denominator, so nothing is
// rounded until the end.
export function meanOfMeans(groups: number[][]): number {
  const kept = groups.filter((g) => g.length);
  if (!kept.length) return 0;
  const common = kept.reduce((l, g) => (l * g.length) / gcd(l, g.length), 1);
  const total = kept.reduce((s, g) => s + g.reduce((a, x) => a + tenths(x), 0) * (common / g.length), 0);
  return toOne(total, common * kept.length);
}

// The move between two figures already shown to one decimal, so the change always matches the two figures.
export const changeBetween = (now: number, then: number) => (tenths(now) - tenths(then)) / 10;
