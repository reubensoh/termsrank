// Clarity, measured in code from the text alone (the PO, 19 Dec 2026: the old site's method, brought back). The AI plays
// no part in it, so the same text always gives the same score.

export const WORDS_PER_MINUTE = 238;

// The value that scores 100 and the value that scores 0. Between them the score moves in a straight line.
export const CLARITY_CURVES = {
  grade: { best: 8, worst: 18 }, // Flesch Kincaid grade: lower reads more easily
  meanSentenceWords: { best: 15, worst: 35 },
  minutesToRead: { best: 10, worst: 60 },
  headingsPer1000: { best: 6, worst: 0 },
} as const;
export const CLARITY_WEIGHTS = { grade: 2, meanSentenceWords: 1, minutesToRead: 1, headingsPer1000: 1, definedTerms: 0.5 } as const;

export type ClarityMeasures = {
  words: number;
  sentences: number;
  meanSentenceWords: number;
  grade: number;
  headings: number;
  headingsPer1000: number;
  definedTerms: number;
  minutesToRead: number;
};
export type ClarityPart = keyof typeof CLARITY_WEIGHTS;

// Syllables in an English word, by vowel groups with the common corrections. Within a syllable or so of a dictionary,
// which is all a reading grade needs.
export function syllables(word: string) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  // A final silent e, -es or -ed (but not after l: "table" keeps its -le), and a leading y, do not count.
  const trimmed = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, trimmed.match(/[aeiouy]{1,2}/g)?.length ?? 0);
}

const DEFINED = /(?:\(\s*["“'‘][A-Z][\w\s-]{0,40}["”'’]\s*\)|["“][A-Z][\w\s-]{0,40}["”]\s+(?:means|refers to|shall mean))/g;
const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

// Headings are the lines our reader marks with "##" as it cleans the page.
export function measure(text: string): ClarityMeasures {
  const lines = text.split("\n");
  const headings = lines.filter((l) => /^#{1,6}\s+\S/.test(l)).length;
  const body = lines.filter((l) => !/^#{1,6}\s/.test(l)).join("\n");
  const flat = body.replace(/\s+/g, " ").trim();
  const words = flat ? flat.split(" ").filter((w) => /[A-Za-z0-9]/.test(w)) : [];
  // A sentence ends at . ! ? before a space and a capital; a line ends one too.
  const sentences = Math.max(1, body.split(/\n+/).flatMap((p) => p.split(/(?<=[.!?])\s+(?=[A-Z"“(])/)).filter((x) => /[A-Za-z]/.test(x)).length);
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  const wc = words.length;
  const grade = wc ? 0.39 * (wc / sentences) + 11.8 * (syl / wc) - 15.59 : 0;
  return {
    words: wc,
    sentences,
    meanSentenceWords: round(wc / sentences),
    grade: round(Math.max(0, grade)),
    headings,
    headingsPer1000: round(wc ? (headings * 1000) / wc : 0),
    definedTerms: (text.match(DEFINED) ?? []).length,
    minutesToRead: round(wc / WORDS_PER_MINUTE),
  };
}

export function curve(value: number, c: { best: number; worst: number }) {
  const t = (value - c.worst) / (c.best - c.worst);
  return Math.round(Math.max(0, Math.min(1, t)) * 100);
}

export function clarity(m: ClarityMeasures) {
  const parts: Record<ClarityPart, number> = {
    grade: curve(m.grade, CLARITY_CURVES.grade),
    meanSentenceWords: curve(m.meanSentenceWords, CLARITY_CURVES.meanSentenceWords),
    minutesToRead: curve(m.minutesToRead, CLARITY_CURVES.minutesToRead),
    headingsPer1000: curve(m.headingsPer1000, CLARITY_CURVES.headingsPer1000),
    definedTerms: m.definedTerms > 0 ? 100 : 0,
  };
  const keys = Object.keys(CLARITY_WEIGHTS) as ClarityPart[];
  const total = keys.reduce((n, k) => n + CLARITY_WEIGHTS[k], 0);
  const sum = keys.reduce((n, k) => n + parts[k] * CLARITY_WEIGHTS[k], 0);
  return { score: Math.round((sum / total) * 10) / 10, parts };
}

// Measures kept from an earlier version of the method, or none at all, are measured again.
export const isMeasures = (m: unknown): m is ClarityMeasures =>
  !!m && typeof m === "object" && (["words", "sentences", "meanSentenceWords", "grade", "headings", "headingsPer1000", "definedTerms", "minutesToRead"] as const).every((k) => typeof (m as Record<string, unknown>)[k] === "number");
