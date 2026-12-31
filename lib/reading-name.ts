// The reading screen and its corner box share this name, so Minimise this screen shrinks one into the other
// (the PO, 31 Dec 2026). One reading, one name: a page never shows both, since a box stays off its own page.
export const readingName = (slug: string) => `reading-${slug.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
