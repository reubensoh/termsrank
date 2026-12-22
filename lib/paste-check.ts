// An admin's check of a pasted text (the PO, 22 Dec 2026). The text we read came from someone's paste, as its page
// refuses our reader. An admin copies the page by hand and pastes it again. If the two agree, the reading is
// published at once, with no other button to press. No AI is used.
//
// They agree when nearly every sentence of the text we read is in the admin's copy, and every quote the reading rests
// on is in it word for word. The admin's copy may hold more (menus, a footer): only the text we read is checked.
export const SENTENCES_NEEDED = 0.95;

// Letters and digits only, one space between words: two copies of one page differ in quote marks, dashes and spacing.
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const sentences = (text: string) => [
  ...new Set(
    text
      .split(/(?<=[.!?])\s+|\n+/)
      .map(plain)
      .filter((s) => s.split(" ").length >= 4),
  ),
];

export type PasteCheck = { sentences: number; found: number; quotes: number; quotesFound: number; pass: boolean };

export function checkPaste(held: string, again: string, quotes: string[]): PasteCheck {
  const hay = ` ${plain(again)} `;
  const has = (s: string) => s.length > 0 && hay.includes(` ${s} `);
  const all = sentences(held);
  const found = all.filter(has).length;
  const wanted = [...new Set(quotes.map(plain).filter(Boolean))];
  const quotesFound = wanted.filter(has).length;
  const pass = all.length > 0 && found / all.length >= SENTENCES_NEEDED && quotesFound === wanted.length;
  return { sentences: all.length, found, quotes: wanted.length, quotesFound, pass };
}

// The fewest sentences that must match for a pass.
export const sentencesNeeded = (n: number) => Math.ceil(n * SENTENCES_NEEDED);
