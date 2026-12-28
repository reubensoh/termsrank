// The longest quote any check accepts, in words (the PO, 28 Dec 2026). The reader is still asked for at most 60 words
// (lib/instructions.ts, lib/region.ts); 80 only lets a quote a few words over stand, so a whole clause is not lost to
// our own limit. Every other rule stays: word for word in the document's own text, never stitched, two a point.
export const QUOTE_MAX_WORDS = 80;

export const withinLimit = (quote: string) => quote.trim().split(/\s+/).length <= QUOTE_MAX_WORDS;
