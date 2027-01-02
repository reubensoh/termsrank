import { UNSTEADY } from "./copy";
// U: unsteady. The readings did not agree on the point, so it shows no label and is not scored (25 Dec 2026).
export type Label = "C" | "CC" | "N" | "R" | "X" | "U";
export type DocType = "terms" | "privacy";

export const POINTS = [
  { n: 1, short: "AI training", q: "Do they train AI on your data?" },
  { n: 2, short: "Keeping data", q: "How long do they keep your data?" },
  { n: 3, short: "Tracking and sharing", q: "Do they sell your data, share it, or track you?" }, // Signed by the PO, 21 Dec 2026.
  { n: 4, short: "Deletion", q: "Can you get your data deleted when you ask?" },
  { n: 5, short: "Changes", q: "Do they tell you before the terms change?" },
  { n: 6, short: "Your content", q: "What rights do they get over your content?" },
  { n: 7, short: "Disputes", q: "How are disputes settled, and what can you recover?" },
  { n: 8, short: "Leaving and closing", q: "Can you leave, and what does it cost?" }, // Signed by the PO, 19 Dec 2026.
];

const WORDS: Record<Label, string> = {
  C: "In your favour",
  CC: "In your favour, with exceptions",
  N: "No promise either way",
  R: "The company keeps the right",
  X: "We didn't find it",
  U: UNSTEADY,
};

export function labelWords(label: Label, n: number) {
  if (label === "R" && n === 7) return "You give up a right";
  return WORDS[label];
}

// Signed by the PO, 28 Dec 2026: a point this kind of document rarely answers now shows "We didn't
// find it" like any other, and this hint sits under its finding. Was, in the label's place: "Usually in the privacy
// policy, not the terms." and "Usually in the terms, not the privacy policy."
export const notCovered = (type: DocType) => (type === "terms" ? "Privacy policies usually cover this." : "Terms of service usually cover this.");

// How much each answer earns. Labels are stored; scores are worked out on show.
// Saying nothing firm earns 35, below the middle (the PO, 20 Dec 2026).
// U is never counted: applies() leaves it out of every score.
export const VALUE: Record<Label, number> = { C: 1, CC: 0.75, N: 0.35, X: 0.25, R: 0, U: 0 };
// The marks the admin trial page tries. The same as VALUE unless new marks are being tried.
export const NEXT_VALUE: Record<Label, number> = VALUE;

// The points each kind of document ought to answer.
export const EXPECTED: Record<DocType, number[]> = {
  privacy: [1, 2, 3, 4],
  terms: [1, 5, 6, 7, 8],
};

export const MIN_TO_RANK = 4;

// A main document, or one read before kinds were found (28 Dec 2026). Every other kind ranks only on what it answers
// itself, shows no number when it does not rank, and never moves a median or a parent.
export const isMain = (d: { kind?: string | null }) => !d.kind || d.kind === "main";
export const FREE_READINGS = 3; // for each person, in total, unless an admin sets theirs
export const SITE_DAILY = 50; // new links a day from everyone but admins (the security audit, finding 4)
export const PASTE_TRIES = 3; // for each failed link
// Characters. Set from the longest document we hold, 257,456 characters on 2 Jan 2027, with room to spare (the security
// fixes, fix B): a paste longer than any real document is not one, and would cost a great deal to read.
export const MAX_PASTE = 300_000;

export function applies(type: DocType, n: number, label: Label) {
  if (label === "U") return false;
  return EXPECTED[type].includes(n) || label !== "X";
}

// A main document ranks on the points it ought to answer, found or not: its silence is worth reporting. Any other
// document (an add-on, extra terms, rules) ranks only on what it answers itself, since its silence usually means the
// main document covers it (the PO, 28 Dec 2026: every document is ranked when it says enough).
export function score(type: DocType, points: { n: number; label: Label }[], values: Record<Label, number> = VALUE, main = true) {
  const used = points.filter((p) => applies(type, p.n, p.label));
  // Counted in whole hundredths, so a score that falls exactly on a half always rounds up (26.25 and 16.25 both).
  // In fractions of one, the same half could land just under or just over and round either way (26 Dec 2026).
  const earned = used.reduce((s, p) => s + Math.round(values[p.label] * 100), 0);
  const found = points.filter((p) => p.label !== "X" && p.label !== "U").length;
  const value = used.length ? Math.round((earned * 10) / used.length) / 10 : 0;
  return { value, found, applying: used.length, ranked: (main ? used.length : found) >= MIN_TO_RANK };
}
