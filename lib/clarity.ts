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
  v: number;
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

// The version of the measures. Measures kept under an earlier version are measured again from the text.
export const MEASURES_VERSION = 2;

const WORDS = (line: string) => line.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

// A line that reads like a heading: 1 to 10 words, starting with a capital or a section number, not ending like a
// sentence or like an address or a date, and not a list item.
const headingLike = (line: string) => {
  const n = WORDS(line);
  return n >= 1 && n <= 10 && /^(?:\d+(?:\.\d+)*\.?\s+|[A-Z]\.\s+)?\p{Lu}/u.test(line) && !/[.,;:!\d]$/.test(line) && !/^[-•*]/.test(line);
};

// A numbered heading that runs into its paragraph: "2. Eligibility. You must be 18."
const RUN_IN = /^\d+(?:\.\d+)*\.?\s+\p{Lu}[\p{L}'’-]*(?:\s+(?:and|or|of|the|to|for|in|on|with|&|\p{Lu}[\p{L}'’-]*)){0,7}\.\s+\p{Lu}/u;

// Fewer marked headings than this, and we look for headings the page did not mark.
export const MARKED_ENOUGH = 3;

// The headings in a text (the PO, 19 Dec 2026). First, the lines our reader marks with "##". A page or pasted text that
// marks fewer than MARKED_ENOUGH also counts a short line of its own that a paragraph follows, and a numbered heading
// that runs into its paragraph. Returns the heading lines and the rest.
export function splitHeadings(text: string) {
  // A mark left on a line of its own belongs to the next line.
  const lines = text.replace(/^(#{1,6})[ \t]*\n+[ \t]*(?=\S)/gm, "$1 ").split("\n").map((l) => l.trim());
  const filled = lines.filter((l) => l !== "" && !/^#{1,6}$/.test(l));
  const marked = filled.filter((l) => /^#{1,6}\s+\S/.test(l)).length;
  const look = marked < MARKED_ENOUGH;
  const headings: string[] = [];
  const body: string[] = [];
  filled.forEach((line, i) => {
    if (/^#{1,6}\s/.test(line)) return void headings.push(line);
    const next = filled[i + 1] ?? "";
    if (look && headingLike(line) && !/^#/.test(next) && !headingLike(next) && WORDS(next) >= 12) return void headings.push(line);
    if (look && RUN_IN.test(line)) headings.push(line.slice(0, line.indexOf(". ", line.search(/\p{Lu}/u)) + 1));
    body.push(line);
  });
  return { headings, body: body.join("\n") };
}

export function measure(text: string): ClarityMeasures {
  const split = splitHeadings(text);
  const headings = split.headings.length;
  const body = split.body;
  const flat = body.replace(/\s+/g, " ").trim();
  const words = flat ? flat.split(" ").filter((w) => /[A-Za-z0-9]/.test(w)) : [];
  // A sentence ends at . ! ? before a space and a capital; a line ends one too.
  const sentences = Math.max(1, body.split(/\n+/).flatMap((p) => p.split(/(?<=[.!?])\s+(?=[A-Z"“(])/)).filter((x) => /[A-Za-z]/.test(x)).length);
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  const wc = words.length;
  const grade = wc ? 0.39 * (wc / sentences) + 11.8 * (syl / wc) - 15.59 : 0;
  return {
    v: MEASURES_VERSION,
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
  !!m && typeof m === "object" && (m as Record<string, unknown>).v === MEASURES_VERSION && (["words", "sentences", "meanSentenceWords", "grade", "headings", "headingsPer1000", "definedTerms", "minutesToRead"] as const).every((k) => typeof (m as Record<string, unknown>)[k] === "number");
